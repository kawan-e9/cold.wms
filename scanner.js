/* Cold WMS v4.0 — scanner.js
   Pemindai laporan ala CamScanner, semua proses lokal di perangkat:
   deteksi tepi kertas sederhana, sudut geser manual, koreksi perspektif
   empat titik (warp murni canvas), penajaman Warna/Abu-abu/Hitam-Putih,
   simpan JPG + PDF satu halaman (JPEG tertanam, dibuat manual),
   Bagikan lewat Web Share API, teruskan ke Foto Laporan.
   Tanpa library eksternal, tanpa unggahan ke server mana pun. */
(function () {
    "use strict";

    var srcCanvas = null;      /* foto asli, diperkecil maks 2000px sisi panjang */
    var corners = null;        /* [{x,y} x4] TL,TR,BR,BL dalam koordinat srcCanvas */
    var mode = "warna";        /* warna | abu | bw */
    var resultCanvas = null;   /* hasil warp + penajaman */
    var dragIdx = -1;

    function el(id) { return document.getElementById(id); }
    function toast(m) { if (window.__wmsToast) window.__wmsToast(m); }
    function todayStr() {
        if (window.__wmsToday) return window.__wmsToday();
        var d = new Date();
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    }
    function setStatus(m) { var n = el("scan-status"); if (n) n.textContent = m; }

    /* ---------- Deteksi tepi: kontur terang terbesar -> empat sudut ---------- */
    function detectCorners(canvas) {
        var W = canvas.width, H = canvas.height;
        var sw = 160, sh = Math.max(2, Math.round(160 * H / W));
        var small = document.createElement("canvas"); small.width = sw; small.height = sh;
        var sctx = small.getContext("2d", { willReadFrequently: true });
        sctx.drawImage(canvas, 0, 0, sw, sh);
        var data;
        try { data = sctx.getImageData(0, 0, sw, sh).data; } catch (e) { return null; }
        var lum = new Float32Array(sw * sh), i, x, y;
        var hist = new Array(256).fill(0);
        for (i = 0; i < sw * sh; i++) {
            var l = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
            lum[i] = l; hist[Math.min(255, Math.round(l))]++;
        }
        /* Ambang Otsu: pisah kertas terang dari latar lebih gelap. */
        var total = sw * sh, sum = 0, t;
        for (t = 0; t < 256; t++) sum += t * hist[t];
        var sumB = 0, wB = 0, maxVar = -1, thr = 160;
        for (t = 0; t < 256; t++) {
            wB += hist[t]; if (!wB) continue;
            var wF = total - wB; if (!wF) break;
            sumB += t * hist[t];
            var mB = sumB / wB, mF = (sum - sumB) / wF;
            var between = wB * wF * (mB - mF) * (mB - mF);
            if (between > maxVar) { maxVar = between; thr = t; }
        }
        thr = Math.max(90, Math.min(220, thr));
        /* Titik terang: sudut ekstrem dari kombinasi x+y dan x-y. */
        var tl = null, tr = null, br = null, bl = null, bright = 0;
        for (y = 0; y < sh; y++) for (x = 0; x < sw; x++) {
            if (lum[y * sw + x] < thr) continue;
            bright++;
            var s1 = x + y, s2 = x - y;
            if (!tl || s1 < tl.s) tl = { x: x, y: y, s: s1 };
            if (!br || s1 > br.s) br = { x: x, y: y, s: s1 };
            if (!tr || s2 > tr.s) tr = { x: x, y: y, s: s2 };
            if (!bl || s2 < bl.s) bl = { x: x, y: y, s: s2 };
        }
        if (!tl || bright < total * 0.08 || bright > total * 0.98) return null;
        var kx = W / sw, ky = H / sh;
        var pts = [tl, tr, br, bl].map(function (p) { return { x: p.x * kx, y: p.y * ky }; });
        /* Tolak hasil mustahil: luas terlalu kecil. */
        var area = Math.abs((pts[1].x - pts[0].x) * (pts[3].y - pts[0].y) - (pts[3].x - pts[0].x) * (pts[1].y - pts[0].y));
        if (area < W * H * 0.05) return null;
        return pts;
    }
    function defaultCorners(W, H) {
        var mx = W * 0.06, my = H * 0.06;
        return [{ x: mx, y: my }, { x: W - mx, y: my }, { x: W - mx, y: H - my }, { x: mx, y: H - my }];
    }

    /* ---------- Warp perspektif empat titik (homografi murni) ---------- */
    function solveHomography(src, dst) {
        /* Selesaikan H (3x3, h33=1) yang memetakan dst -> src, 8 persamaan. */
        var A = [], b = [], i;
        for (i = 0; i < 4; i++) {
            var X = dst[i].x, Y = dst[i].y, u = src[i].x, v = src[i].y;
            A.push([X, Y, 1, 0, 0, 0, -u * X, -u * Y]); b.push(u);
            A.push([0, 0, 0, X, Y, 1, -v * X, -v * Y]); b.push(v);
        }
        var n = 8, r, c, k;
        for (c = 0; c < n; c++) {
            var piv = c;
            for (r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
            if (Math.abs(A[piv][c]) < 1e-12) return null;
            var tmpA = A[c]; A[c] = A[piv]; A[piv] = tmpA;
            var tmpB = b[c]; b[c] = b[piv]; b[piv] = tmpB;
            for (r = 0; r < n; r++) {
                if (r === c) continue;
                var f = A[r][c] / A[c][c];
                for (k = c; k < n; k++) A[r][k] -= f * A[c][k];
                b[r] -= f * b[c];
            }
        }
        var h = [];
        for (i = 0; i < n; i++) h.push(b[i] / A[i][i]);
        return h; /* [h11,h12,h13,h21,h22,h23,h31,h32] */
    }
    function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
    function warpPerspective(canvas, pts) {
        var outW = Math.round(Math.max(dist(pts[0], pts[1]), dist(pts[3], pts[2])));
        var outH = Math.round(Math.max(dist(pts[0], pts[3]), dist(pts[1], pts[2])));
        outW = Math.max(50, Math.min(2000, outW)); outH = Math.max(50, Math.min(2600, outH));
        var dst = [{ x: 0, y: 0 }, { x: outW - 1, y: 0 }, { x: outW - 1, y: outH - 1 }, { x: 0, y: outH - 1 }];
        var h = solveHomography(pts, dst);
        if (!h) return null;
        var sctx = canvas.getContext("2d", { willReadFrequently: true });
        var sData = sctx.getImageData(0, 0, canvas.width, canvas.height);
        var sd = sData.data, sW = canvas.width, sH = canvas.height;
        var out = document.createElement("canvas"); out.width = outW; out.height = outH;
        var octx = out.getContext("2d");
        var oData = octx.createImageData(outW, outH), od = oData.data;
        for (var y = 0; y < outH; y++) {
            for (var x = 0; x < outW; x++) {
                var den = h[6] * x + h[7] * y + 1;
                var u = (h[0] * x + h[1] * y + h[2]) / den;
                var v = (h[3] * x + h[4] * y + h[5]) / den;
                var oi = (y * outW + x) * 4;
                if (u < 0 || v < 0 || u > sW - 1 || v > sH - 1) {
                    od[oi] = od[oi + 1] = od[oi + 2] = 255; od[oi + 3] = 255; continue;
                }
                /* Bilinear */
                var x0 = Math.floor(u), y0 = Math.floor(v);
                var x1 = Math.min(sW - 1, x0 + 1), y1 = Math.min(sH - 1, y0 + 1);
                var fx = u - x0, fy = v - y0;
                for (var ch = 0; ch < 3; ch++) {
                    var top = sd[(y0 * sW + x0) * 4 + ch] * (1 - fx) + sd[(y0 * sW + x1) * 4 + ch] * fx;
                    var bot = sd[(y1 * sW + x0) * 4 + ch] * (1 - fx) + sd[(y1 * sW + x1) * 4 + ch] * fx;
                    od[oi + ch] = top * (1 - fy) + bot * fy;
                }
                od[oi + 3] = 255;
            }
        }
        octx.putImageData(oData, 0, 0);
        return out;
    }

    /* ---------- Penajaman ---------- */
    function enhance(canvas, m, contrast, brightness) {
        var ctx = canvas.getContext("2d", { willReadFrequently: true });
        var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        var d = img.data;
        var c = contrast; /* -50..50 */
        var factor = (259 * (c + 255)) / (255 * (259 - c));
        for (var i = 0; i < d.length; i += 4) {
            var r = d[i], g = d[i + 1], b = d[i + 2];
            if (m === "abu" || m === "bw") {
                var l = 0.299 * r + 0.587 * g + 0.114 * b;
                r = g = b = l;
            }
            r = factor * (r - 128) + 128 + brightness;
            g = factor * (g - 128) + 128 + brightness;
            b = factor * (b - 128) + 128 + brightness;
            if (m === "bw") {
                var v = ((r + g + b) / 3) > 165 ? 255 : 0;
                r = g = b = v;
            }
            d[i] = Math.max(0, Math.min(255, r));
            d[i + 1] = Math.max(0, Math.min(255, g));
            d[i + 2] = Math.max(0, Math.min(255, b));
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }
    function sliderVal(id, def) { var n = el(id); return n ? Number(n.value) : def; }
    function buildResult() {
        if (!srcCanvas || !corners) return null;
        var warped = warpPerspective(srcCanvas, corners);
        if (!warped) return null;
        resultCanvas = enhance(warped, mode, sliderVal("scan-contrast", 18), sliderVal("scan-brightness", 8));
        var prev = el("scan-result");
        if (prev) { prev.src = resultCanvas.toDataURL("image/jpeg", 0.85); prev.classList.remove("hidden"); }
        ["btn-scan-jpg", "btn-scan-pdf", "btn-scan-share", "btn-scan-foto"].forEach(function (id) {
            var b = el(id); if (b) b.disabled = false;
        });
        setStatus("Hasil siap: " + resultCanvas.width + "×" + resultCanvas.height + " px. Simpan, bagikan, atau pakai untuk Foto Laporan.");
        return resultCanvas;
    }

    /* ---------- Pratinjau + geser sudut ---------- */
    function drawPreview() {
        var cv = el("scan-canvas"); if (!cv || !srcCanvas) return;
        var maxW = cv.parentElement ? Math.min(440, cv.parentElement.clientWidth - 4) : 360;
        var scale = maxW / srcCanvas.width;
        cv.width = Math.round(srcCanvas.width * scale);
        cv.height = Math.round(srcCanvas.height * scale);
        cv.style.width = cv.width + "px"; cv.style.height = cv.height + "px";
        cv.dataset.scale = scale;
        var ctx = cv.getContext("2d");
        ctx.drawImage(srcCanvas, 0, 0, cv.width, cv.height);
        if (corners) {
            ctx.strokeStyle = "#0ea5e9"; ctx.lineWidth = 3;
            ctx.beginPath();
            corners.forEach(function (p, i) {
                var px = p.x * scale, py = p.y * scale;
                if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            });
            ctx.closePath(); ctx.stroke();
            corners.forEach(function (p) {
                ctx.beginPath();
                ctx.arc(p.x * scale, p.y * scale, 17, 0, Math.PI * 2);
                ctx.fillStyle = "rgba(14,165,233,.35)"; ctx.fill();
                ctx.beginPath();
                ctx.arc(p.x * scale, p.y * scale, 8, 0, Math.PI * 2);
                ctx.fillStyle = "#0284c7"; ctx.fill();
                ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
            });
        }
    }
    function canvasPos(ev) {
        var cv = el("scan-canvas"), rect = cv.getBoundingClientRect();
        var scale = Number(cv.dataset.scale) || 1;
        var cx = (ev.touches ? ev.touches[0].clientX : ev.clientX);
        var cy = (ev.touches ? ev.touches[0].clientY : ev.clientY);
        return { x: (cx - rect.left) / scale, y: (cy - rect.top) / scale, scale: scale };
    }
    function bindDrag() {
        var cv = el("scan-canvas"); if (!cv || cv.dataset.bound) return;
        cv.dataset.bound = "1";
        cv.style.touchAction = "none";
        function down(ev) {
            if (!corners) return;
            var pos = canvasPos(ev), best = 44 / pos.scale; dragIdx = -1;
            corners.forEach(function (p, i) {
                var d = Math.hypot(p.x - pos.x, p.y - pos.y);
                if (d < best) { best = d; dragIdx = i; }
            });
            if (dragIdx >= 0) ev.preventDefault();
        }
        function move(ev) {
            if (dragIdx < 0 || !srcCanvas) return;
            ev.preventDefault();
            var pos = canvasPos(ev);
            corners[dragIdx] = {
                x: Math.max(0, Math.min(srcCanvas.width, pos.x)),
                y: Math.max(0, Math.min(srcCanvas.height, pos.y))
            };
            drawPreview();
        }
        function up() { if (dragIdx >= 0) { dragIdx = -1; buildResult(); } }
        cv.addEventListener("pointerdown", down);
        cv.addEventListener("pointermove", move);
        cv.addEventListener("pointerup", up);
        cv.addEventListener("pointercancel", up);
    }

    /* ---------- Muat foto ---------- */
    function loadImageFile(file) {
        if (!file) return;
        setStatus("Memuat foto…");
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () {
            URL.revokeObjectURL(url);
            var maxSide = 2000;
            var scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
            srcCanvas = document.createElement("canvas");
            srcCanvas.width = Math.round(img.naturalWidth * scale);
            srcCanvas.height = Math.round(img.naturalHeight * scale);
            srcCanvas.getContext("2d").drawImage(img, 0, 0, srcCanvas.width, srcCanvas.height);
            corners = detectCorners(srcCanvas);
            if (corners) setStatus("Tepi kertas terdeteksi. Geser titik biru bila meleset, lalu hasil di bawah.");
            else { corners = defaultCorners(srcCanvas.width, srcCanvas.height); setStatus("Tepi tidak terdeteksi pasti. Geser empat titik biru ke sudut kertas."); }
            drawPreview();
            buildResult();
        };
        img.onerror = function () { URL.revokeObjectURL(url); setStatus("Foto gagal dimuat. Coba foto lain."); };
        img.src = url;
    }

    /* ---------- Simpan JPG / PDF / Bagikan ---------- */
    function downloadBlob(blob, filename) {
        try {
            var url = URL.createObjectURL(blob);
            var a = document.createElement("a");
            a.href = url; a.download = filename;
            document.body.appendChild(a); a.click();
            setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 300);
            return true;
        } catch (e) { toast("Unduh tidak didukung di mode ini."); return false; }
    }
    function resultJpegBlob(cb) {
        if (!resultCanvas) { toast("Pindai dulu fotonya."); return; }
        resultCanvas.toBlob(function (b) { cb(b); }, "image/jpeg", 0.9);
    }
    /* PDF satu halaman manual: JPEG tertanam sebagai XObject DCTDecode. */
    function jpegToPdf(jpegBytes, imgW, imgH) {
        var pageW = 595, pageH = 842; /* A4 pt */
        var scale = Math.min(pageW / imgW, pageH / imgH);
        var w = Math.round(imgW * scale), h = Math.round(imgH * scale);
        var x = Math.round((pageW - w) / 2), y = Math.round((pageH - h) / 2);
        var enc = new TextEncoder();
        var parts = [], offsets = [], len = 0;
        function push(bytes) { parts.push(bytes); len += bytes.length; }
        function pushStr(s) { push(enc.encode(s)); }
        pushStr("%PDF-1.4\n");
        function obj(num, bodyFn) { offsets[num] = len; pushStr(num + " 0 obj\n"); bodyFn(); pushStr("\nendobj\n"); }
        obj(1, function () { pushStr("<< /Type /Catalog /Pages 2 0 R >>"); });
        obj(2, function () { pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"); });
        obj(3, function () { pushStr("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pageW + " " + pageH + "] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>"); });
        obj(4, function () {
            pushStr("<< /Type /XObject /Subtype /Image /Width " + imgW + " /Height " + imgH +
                " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpegBytes.length + " >>\nstream\n");
            push(jpegBytes); pushStr("\nendstream");
        });
        var content = "q " + w + " 0 0 " + h + " " + x + " " + y + " cm /Im1 Do Q";
        obj(5, function () { pushStr("<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream"); });
        var xrefAt = len;
        var xref = "xref\n0 6\n0000000000 65535 f \n";
        for (var i = 1; i <= 5; i++) xref += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
        pushStr(xref + "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xrefAt + "\n%%EOF");
        var out = new Uint8Array(len), pos = 0;
        parts.forEach(function (p) { out.set(p, pos); pos += p.length; });
        return new Blob([out], { type: "application/pdf" });
    }
    function saveJpg() {
        resultJpegBlob(function (b) {
            if (b && downloadBlob(b, "laporan-" + todayStr() + ".jpg")) toast("JPG laporan tersimpan.");
        });
    }
    function savePdf() {
        resultJpegBlob(function (b) {
            if (!b) return;
            b.arrayBuffer().then(function (buf) {
                var pdf = jpegToPdf(new Uint8Array(buf), resultCanvas.width, resultCanvas.height);
                if (downloadBlob(pdf, "laporan-" + todayStr() + ".pdf")) toast("PDF laporan tersimpan.");
            });
        });
    }
    function shareResult() {
        resultJpegBlob(function (b) {
            if (!b) return;
            var name = "laporan-" + todayStr() + ".jpg";
            var file = null;
            try { file = new File([b], name, { type: "image/jpeg" }); } catch (e) {}
            if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                navigator.share({ files: [file], title: "Laporan " + todayStr() }).catch(function () {});
            } else {
                downloadBlob(b, name);
                toast("Bagikan berkas tidak didukung di sini, JPG diunduh. Kirim manual ke KakaoTalk.");
            }
        });
    }
    function useForPhoto() {
        resultJpegBlob(function (b) {
            if (!b) return;
            var file;
            try { file = new File([b], "laporan-" + todayStr() + ".jpg", { type: "image/jpeg" }); }
            catch (e) { file = b; file.name = "laporan-" + todayStr() + ".jpg"; }
            closeScanner();
            if (window.__wmsPhotoFromScan) window.__wmsPhotoFromScan(file);
        });
    }

    /* ---------- Modal ---------- */
    function openScanner() {
        var m = el("scan-modal"); if (m) m.classList.remove("hidden");
        bindDrag();
        if (srcCanvas) drawPreview();
    }
    function closeScanner() {
        var m = el("scan-modal"); if (m) m.classList.add("hidden");
    }
    function setMode(m) {
        mode = m;
        ["warna", "abu", "bw"].forEach(function (k) {
            var b = el("scan-mode-" + k);
            if (b) b.classList.toggle("scan-mode-active", k === m);
        });
        if (srcCanvas) buildResult();
    }

    window.WMS = window.WMS || {};
    window.WMS.openScanner = openScanner;
    window.WMS.closeScanner = closeScanner;
    window.WMS.scanFile = function (inputEl) {
        var f = inputEl.files && inputEl.files[0];
        loadImageFile(f);
        inputEl.value = "";
    };
    window.WMS.scanSetMode = setMode;
    window.WMS.scanAdjust = function () { if (srcCanvas) buildResult(); };
    window.WMS.scanSaveJpg = saveJpg;
    window.WMS.scanSavePdf = savePdf;
    window.WMS.scanShare = shareResult;
    window.WMS.scanUseForPhoto = useForPhoto;
    window.WMS.scanResetCorners = function () {
        if (!srcCanvas) return;
        corners = detectCorners(srcCanvas) || defaultCorners(srcCanvas.width, srcCanvas.height);
        drawPreview(); buildResult();
    };
    /* Untuk uji otomatis: akses fungsi inti tanpa UI. */
    window.__scannerCore = {
        detectCorners: detectCorners, warpPerspective: warpPerspective,
        enhance: enhance, jpegToPdf: jpegToPdf, defaultCorners: defaultCorners,
        loadImageFile: loadImageFile,
        getResult: function () { return resultCanvas; },
        getCorners: function () { return corners; }
    };
})();
