/* Cold WMS — app.js
   Script utama aplikasi (state, stok K1-K6, antrean rit, Foto Laporan,
   ekspor laporan). Dipindah apa adanya dari index.html satu-file
   (Fase 1 modularisasi); perilaku dan format data tidak berubah.
   Catatan: di dalam berkas ini ada template string laporan PDF yang
   memuat teks penutup body/html — itu isi string, bukan markup halaman. */
(function () {
    "use strict";

    var APP_VERSION = "4.7";
    /* Pintasan CamScanner: pemindai bawaan v4.0 dicabut (hasil di HP tidak
       optimal); laporan dipindai di CamScanner, hasilnya dipilih lewat
       Foto Laporan seperti semula. */
    var CAMSCANNER_PACKAGE = "com.intsig.camscanner";
    var CAMSCANNER_PLAY_URL = "https://play.google.com/store/apps/details?id=" + CAMSCANNER_PACKAGE;
    var CAMSCANNER_INTENT_URL = "intent://#Intent;action=android.intent.action.MAIN;" +
        "category=android.intent.category.LAUNCHER;package=" + CAMSCANNER_PACKAGE +
        ";S.browser_fallback_url=" + encodeURIComponent(CAMSCANNER_PLAY_URL) + ";end";
    var SCHEMA_VERSION = 2;
    var STORAGE_KEY = "icefoodenvine_html_wms_v40_splitroom";
    var ROOM_IDS = ["1", "2", "3", "4", "5", "6"];
    var PALLETS_PER_RIT = 18;
    var BASELINE_DATE = "2026-11-19";
    function getLocalTodayISO(dateObj) {
        var dt = dateObj || new Date();
        return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
    }
    var TODAY_OPERATIONAL = getLocalTodayISO();
    function getOperationalToday() {
        return getLocalTodayISO();
    }
    var DAY_KR = ["일", "월", "화", "수", "목", "금", "토"];
    var DAY_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

    var SHIFT_SHEET_ROWS = [
        { key: "nightProd", kr: "야간 생산", idLabel: "Produksi Malam", highlight: true },
        { key: "dayProd", kr: "주간 생산", idLabel: "Produksi Siang", highlight: false },
        { key: "coldOut", kr: "냉동 출고", idLabel: "Keluar Cold-Storage", highlight: false },
        { key: "chillerStock", kr: "냉장 재고", idLabel: "Stok Chiller", highlight: false },
        { key: "anteroomStock", kr: "전실재고", idLabel: "Stok Ruang Depan", highlight: false }
    ];

    var SVG_PHONE = '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';
    var SVG_MSG = '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><line x1="9" y1="9" x2="15" y2="9"/><line x1="9" y1="13" x2="13" y2="13"/></svg>';
    var SVG_CHECK = '<svg class="w-3.5 h-3.5 text-emerald-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="20 6 9 17 4 12"/></svg>';
    var SVG_EDIT = '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';
    var SVG_CLOCK = '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
    var SVG_CANCEL = '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>';
    var SVG_UNDO = '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>';
    var SVG_ALERT = '<svg class="w-4 h-4 shrink-0 inline-block align-[-2px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
    var SVG_BLOCK = '<svg class="w-4 h-4 shrink-0 inline-block align-[-2px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="4.9" y1="4.9" x2="19.1" y2="19.1"/></svg>';
    var SVG_NAV = '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';
    var ORIGIN_FACTORY_KR = "(주)아이스푸드앤바인 음성3공장";

    function el(id) { return document.getElementById(id); }
    function setText(id, txt) { var n = el(id); if (n) n.textContent = txt; }
    function setHTML(id, html) { var n = el(id); if (n) n.innerHTML = html; }
    function setVal(id, val) { var n = el(id); if (n && document.activeElement !== n) n.value = val; }
    function showEl(id, show) { var n = el(id); if (n) n.classList.toggle("hidden", !show); }

    function esc(s) {
        return String(s == null ? "" : s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "\u2019");
    }

    function nowHHMM() {
        var d = new Date();
        return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    }

    var __uidCounter = 0;
    function uid(prefix) {
        __uidCounter = (__uidCounter + 1) % 1000000;
        return (prefix || "id-") + Date.now().toString(36) + "-" + __uidCounter.toString(36) + "-" + Math.random().toString(36).slice(2, 8);
    }

    function parseClockMinutes(hhmm) {
        var m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
        if (!m) return null;
        return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    }

    function sanitizePhone(phone) {
        return String(phone || "").replace(/[^0-9+]/g, "");
    }

    function buildDriverSmsTemplate(item, tplType) {
        var dest = item.center || "센터";
        var plate = item.plate || "";
        var timeInfo = (item.schedTime && item.schedTime !== "Rutin")
            ? item.schedTime + " 상차 예정인데"
            : "금일 상차 일정 관련하여";
        if (tplType === "dock") {
            return "안녕하세요 기사님 (" + plate + "), (주)아이스푸드앤바인 음성3공장 출고팀입니다. 현재 도크 상차 준비 완료되었습니다. 도착 즉시 출고팀 사무실로 연락 부탁드립니다.";
        }
        if (tplType === "delay") {
            return "안녕하세요 기사님 (" + plate + "), (주)아이스푸드앤바인 음성3공장 출고팀입니다. 금일 " + dest + "행 상차 대기 차량이 많아 약 30분 순연 예정입니다. 참고 부탁드립니다.";
        }
        return "안녕하세요 기사님 (" + plate + "), (주)아이스푸드앤바인 음성3공장 출고팀입니다. 금일 " + dest + "행 " + timeInfo + " 현재 어느 정도 오셨을까요? 도착 예정 시간 회신 부탁드립니다.";
    }

    function buildTelHref(phone) {
        var clean = sanitizePhone(phone);
        return clean ? "tel:" + clean : "";
    }

    function defaultKakaoMapDict() {
        return {
            "인천15센터": { query: "쿠팡 인천15센터", url: "" },
            "인천11": { query: "쿠팡 인천11센터", url: "" },
            "인천11센터": { query: "쿠팡 인천11센터", url: "" },
            "곤지암": { query: "쿠팡 곤지암1센터", url: "" },
            "용인5": { query: "쿠팡 용인5캠프", url: "" },
            "양지4(쿠팡)": { query: "쿠팡 양지4센터", url: "" },
            "시흥1(쿠팡)": { query: "쿠팡 시흥1캠프", url: "" },
            "평택쿠팡": { query: "쿠팡 평택1센터", url: "" },
            "성남": { query: "쿠팡 성남1캠프", url: "" },
            "대전1": { query: "쿠팡 대전1센터", url: "" }
        };
    }

    function resolveKakaoMapRoute(centerName) {
        var raw = String(centerName || "").trim();
        var dict = (state && state.kakaoMapDict) || defaultKakaoMapDict();
        var entry = dict[raw];
        if (!entry) {
            var keys = Object.keys(dict);
            for (var i = 0; i < keys.length; i++) {
                if (raw && (raw.indexOf(keys[i]) !== -1 || keys[i].indexOf(raw) !== -1)) {
                    entry = dict[keys[i]];
                    break;
                }
            }
        }
        if (entry && entry.url && /^https?:\/\//i.test(entry.url.trim())) {
            return { href: entry.url.trim(), label: entry.query || raw, isCustom: true };
        }
        var cleanBase = raw.replace(/\(쿠팡\)/g, "").trim();
        var destQuery = (entry && entry.query)
            ? entry.query
            : (/쿠팡/.test(cleanBase) ? cleanBase : ("쿠팡 " + cleanBase + " 물류센터"));
        var routeHref = "https://map.kakao.com/?sName=" + encodeURIComponent(ORIGIN_FACTORY_KR) + "&eName=" + encodeURIComponent(destQuery);
        return { href: routeHref, label: destQuery, isCustom: false };
    }

    /* Split 2 Kamar Helpers */
    function hasValidSplit(item) {
        return Boolean(item && Array.isArray(item.roomSplits) && item.roomSplits.length >= 2);
    }

    function getItemAllocations(item) {
        if (hasValidSplit(item)) {
            return item.roomSplits.map(function (sp) {
                return { room: sp.room || "3", pallets: Math.max(0, Number(sp.pallets) || 0) };
            });
        }
        return [{ room: item.room || "unset", pallets: Math.max(0, Number(item.pallets) || 0) }];
    }

    function getTotalItemPallets(item) {
        if (hasValidSplit(item)) {
            return item.roomSplits.reduce(function (acc, sp) {
                return acc + (Math.max(0, Number(sp.pallets) || 0));
            }, 0);
        }
        return Math.max(0, Number(item.pallets) || 0);
    }

    function shortRoomCode(r) {
        if (!r || r === "unset") return "?";
        if (r === "other") return getOtherLabel();
        return "K" + r;
    }

    function formatItemRoomSummary(item) {
        if (hasValidSplit(item)) {
            return item.roomSplits.map(function (sp) {
                return shortRoomCode(sp.room) + "(" + (Number(sp.pallets) || 0) + "P)";
            }).join("+");
        }
        return formatRoom(item.room);
    }

    function formatItemRoomSummaryKr(item, lblOtherKr) {
        if (hasValidSplit(item)) {
            return item.roomSplits.map(function (sp) {
                var rName = (!sp.room || sp.room === "unset") ? "미배정" : (sp.room === "other" ? lblOtherKr : (sp.room + "번"));
                return rName + "(" + (Number(sp.pallets) || 0) + "P)";
            }).join(" + ");
        }
        if (!item.room || item.room === "unset") return "미배정";
        if (item.room === "other") return lblOtherKr;
        return item.room + "번 창고";
    }

    function createDefaultShiftSheet() {
        return {
            nightProd: { blue: "", white: "" },
            dayProd: { blue: "", white: "" },
            coldOut: { blue: "", white: "" },
            chillerStock: { blue: "", white: "" },
            anteroomStock: { blue: "", white: "" }
        };
    }

    function createEmptyDay(dateStr, openMap) {
        var rooms = {};
        ROOM_IDS.forEach(function (r) {
            rooms[r] = {
                opening: (openMap && openMap[r] !== undefined) ? (Number(openMap[r]) || 0) : 0,
                inbound: 0
            };
        });
        return {
            date: dateStr,
            rooms: rooms,
            shiftSheet: createDefaultShiftSheet(),
            completed: [],
            pending: [],
            cancelled: [],
            stockLogs: [],
            verification: {
                worker: "리즈키",
                supervisor: "과장님 / 이주용",
                status: "Draft",
                note: ""
            }
        };
    }

    function defaultFleetMaster() {
        return [
            { id: "f-1", plate: "경기94아5856", driver: "황철호", phone: "010-5512-5856", center: "성남 / 곤지암" },
            { id: "f-2", plate: "서울87아1308", driver: "심민보", phone: "010-9153-3029", center: "용인5" },
            { id: "f-3", plate: "충북80아4050", driver: "김선현", phone: "010-8266-2290", center: "양지4(쿠팡)" },
            { id: "f-4", plate: "서울87아7307", driver: "정태영", phone: "010-6206-3319", center: "인천11" },
            { id: "f-5", plate: "서울86바9387", driver: "이을령", phone: "010-8829-6366", center: "시흥1(쿠팡)" },
            { id: "f-6", plate: "부산90아7613", driver: "김준용", phone: "010-7556-3254", center: "시흥1(쿠팡)" },
            { id: "f-7", plate: "경남82아8910", driver: "김기윤", phone: "010-2627-3056", center: "평택쿠팡" },
            { id: "f-8", plate: "인천85아4467", driver: "김준유", phone: "010-8893-8488", center: "인천15센터" }
        ];
    }

    function createBaselineState() {
        var day19 = createEmptyDay(BASELINE_DATE, { "1": 0, "2": 0, "3": 477, "4": 422, "5": 0, "6": 0 });
        day19.shiftSheet.coldOut = { blue: 0, white: 72 };
        day19.completed = [
            { id: "c-10", schedTime: "Rutin", actualTime: "11:20", center: "용인5", plate: "서울87아1308", driver: "심민보", phone: "010-9153-3029", room: "3", pallets: 9, sku: "쿠팡 350", grade: "백색 (Putih)", loadType: "출고", issueTag: "Normal", issueRemark: "", rit: "Rit 2", note: "Kamar 3-1" },
            { id: "c-9", schedTime: "Rutin", actualTime: "11:05", center: "곤지암", plate: "경기94아5856", driver: "황철호", phone: "010-5512-5856", room: "3", pallets: 9, sku: "쿠팡 350", grade: "백색 (Putih)", loadType: "출고", issueTag: "Normal", issueRemark: "", rit: "Rit 2", note: "Kamar 3-1" },
            { id: "c-8", schedTime: "10:30", actualTime: "10:35", center: "양지4(쿠팡)", plate: "충북80아4050", driver: "김선현", phone: "010-8266-2290", room: "other", pallets: 18, sku: "쿠팡 350", grade: "백색 (Putih)", loadType: "출고", issueTag: "Normal", issueRemark: "", rit: "Rit 1", note: "Lainnya" },
            { id: "c-7", schedTime: "Rutin", actualTime: "09:15", center: "곤지암", plate: "경기94아5856", driver: "황철호", phone: "010-5512-5856", room: "3", pallets: 9, sku: "쿠팡 350", grade: "백색 (Putih)", loadType: "출고", issueTag: "Normal", issueRemark: "", rit: "Rit 1", note: "Kamar 3-1" },
            { id: "c-6", schedTime: "Rutin", actualTime: "09:00", center: "용인5", plate: "서울87아1308", driver: "심민보", phone: "010-9153-3029", room: "3", pallets: 9, sku: "쿠팡 350", grade: "백색 (Putih)", loadType: "출고", issueTag: "Normal", issueRemark: "", rit: "Rit 1", note: "Kamar 3-1" },
            { id: "c-5", schedTime: "Rutin", actualTime: "08:50", center: "인천11", plate: "서울87아7307", driver: "정태영", phone: "010-6206-3319", room: "4", pallets: 6, sku: "쿠팡 350", grade: "백색 (Putih)", loadType: "출고", issueTag: "Normal", issueRemark: "", rit: "Rit 1", note: "Kamar 4-1" },
            { id: "c-4", schedTime: "08:30", actualTime: "08:31", center: "시흥1(쿠팡)", plate: "서울86바9387", driver: "이을령", phone: "010-8829-6366", room: "4", pallets: 3, sku: "쿠팡 350", grade: "백색 (Putih)", loadType: "출고", issueTag: "Normal", issueRemark: "", rit: "Rit 2", note: "Kamar 4-1" },
            { id: "c-3", schedTime: "08:00", actualTime: "08:04", center: "시흥1(쿠팡)", plate: "부산90아7613", driver: "김준용", phone: "010-7556-3254", room: "4", pallets: 3, sku: "쿠팡 350", grade: "백색 (Putih)", loadType: "출고", issueTag: "Normal", issueRemark: "", rit: "Rit 1", note: "Kamar 4-1" },
            { id: "c-2", schedTime: "07:30", actualTime: "07:32", center: "평택쿠팡", plate: "경남82아8910", driver: "김기윤", phone: "010-2627-3056", room: "4", pallets: 3, sku: "쿠팡 350", grade: "백색 (Putih)", loadType: "출고", issueTag: "Normal", issueRemark: "", rit: "Rit 1", note: "Kamar 4-1" },
            { id: "c-1", schedTime: "07:00", actualTime: "07:05", center: "인천15센터", plate: "인천85아4467", driver: "김준유", phone: "010-8893-8488", room: "4", pallets: 3, sku: "쿠팡 350", grade: "백색 (Putih)", loadType: "출고", issueTag: "Normal", issueRemark: "", rit: "Rit 1", note: "Kamar 4-1" }
        ];
        day19.pending = [
            { id: "p-1", schedTime: "12:30", actualTime: "", center: "성남", plate: "경기94아5856", driver: "황철호", phone: "010-5512-5856", room: "unset", pallets: 18, sku: "쿠팡 350", grade: "백색 (Putih)", loadType: "출고", issueTag: "Normal", issueRemark: "", rit: "Rit 1", note: "Sisa 1 rit terakhir" }
        ];

        var day20 = createEmptyDay(TODAY_OPERATIONAL, { "1": 0, "2": 0, "3": 453, "4": 392, "5": 0, "6": 0 });

        return {
            schemaVersion: SCHEMA_VERSION,
            auditTrail: [],
            changeQueue: [],
            date: TODAY_OPERATIONAL,
            otherLabel: "Lainnya",
            stokLangsungMode: true,
            fleetMaster: defaultFleetMaster(),
            kakaoMapDict: defaultKakaoMapDict(),
            facilityConfig: { lowStockThreshold: 50 },
            days: (function () {
                var dMap = {
                    "2026-11-19": day19,
                    "2026-11-20": day20
                };
                if (!dMap[TODAY_OPERATIONAL]) {
                    dMap[TODAY_OPERATIONAL] = createEmptyDay(TODAY_OPERATIONAL, { "1": 0, "2": 0, "3": 453, "4": 392, "5": 0, "6": 0 });
                }
                return dMap;
            })(),
            archives: [],
            aiDriveConfig: {
                geminiApiKey: "",
                geminiModel: "gemini-2.5-flash"
            }
        };
    }

    function isValidDateKey(k) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k || "")) return false;
        var pp = k.split("-").map(Number);
        var dd = new Date(pp[0], pp[1] - 1, pp[2]);
        return dd.getFullYear() === pp[0] && dd.getMonth() === pp[1] - 1 && dd.getDate() === pp[2];
    }
    function isValidDayObj(d) {
        if (!d || typeof d !== "object" || Array.isArray(d)) return false;
        if (!d.rooms || typeof d.rooms !== "object" || Array.isArray(d.rooms)) return false;
        if (d.pending != null && !Array.isArray(d.pending)) return false;
        if (d.completed != null && !Array.isArray(d.completed)) return false;
        if (d.cancelled != null && !Array.isArray(d.cancelled)) return false;
        if (d.stockLogs != null && !Array.isArray(d.stockLogs)) return false;
        return true;
    }
    function isValidStateObj(obj) {
        if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
        if (!isValidDateKey(obj.date)) return false;
        if (!obj.days || typeof obj.days !== "object" || Array.isArray(obj.days)) return false;
        return Object.keys(obj.days).every(function (k) { return isValidDateKey(k) && isValidDayObj(obj.days[k]); });
    }

    /* Skema berversi: migrasi berurutan, data lama tidak dibuang. */
    function migrateState(parsed) {
        if (!parsed || typeof parsed !== "object") return parsed;
        var v = Number(parsed.schemaVersion) || 1;
        if (v < 2) { /* v1 -> v2: audit trail + antrean perubahan offline */
            if (!Array.isArray(parsed.auditTrail)) parsed.auditTrail = [];
            if (!Array.isArray(parsed.changeQueue)) parsed.changeQueue = [];
            v = 2;
        }
        parsed.schemaVersion = v;
        if (!Array.isArray(parsed.auditTrail)) parsed.auditTrail = [];
        if (!Array.isArray(parsed.changeQueue)) parsed.changeQueue = [];
        return parsed;
    }

    function loadState() {
        try {
            if (!window.localStorage) return createBaselineState();
            var raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) return createBaselineState();
            var parsed = JSON.parse(raw);
            if (!isValidStateObj(parsed)) {
                try { window.localStorage.setItem(STORAGE_KEY + "_corrupt_backup", raw); } catch (e2) {}
                window.__wmsCorruptWarn = true;
                return createBaselineState();
            }
            var def = createBaselineState();
            if (typeof parsed.stokLangsungMode !== "boolean") parsed.stokLangsungMode = true;
            if (!Array.isArray(parsed.fleetMaster)) parsed.fleetMaster = def.fleetMaster;
            if (!parsed.kakaoMapDict || typeof parsed.kakaoMapDict !== "object") parsed.kakaoMapDict = defaultKakaoMapDict();
            if (!Array.isArray(parsed.archives)) parsed.archives = [];
            parsed.facilityConfig = Object.assign({}, def.facilityConfig, parsed.facilityConfig || {});
            parsed.aiDriveConfig = Object.assign({}, def.aiDriveConfig, parsed.aiDriveConfig || {});
            if (parsed.days) {
                var allSorted = Object.keys(parsed.days).sort();
                var prevBeforeToday = allSorted.filter(function (k) { return k < TODAY_OPERATIONAL; });
                var latestPrevKey = prevBeforeToday.length ? prevBeforeToday[prevBeforeToday.length - 1] : null;
                var computedOpen = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "6": 0 };
                if (latestPrevKey && parsed.days[latestPrevKey] && parsed.days[latestPrevKey].rooms) {
                    var pDay = parsed.days[latestPrevKey];
                    var pOutMap = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "6": 0 };
                    (pDay.completed || []).forEach(function (it) {
                        getItemAllocations(it).forEach(function (al) {
                            if (ROOM_IDS.indexOf(al.room) !== -1) pOutMap[al.room] += al.pallets;
                        });
                    });
                    ROOM_IDS.forEach(function (r) {
                        var rm = pDay.rooms[r] || { opening: 0, inbound: 0 };
                        var adj = (pDay.stockLogs || []).reduce(function (a, lg) { return lg.room === r ? a + (Number(lg.delta) || 0) : a; }, 0);
                        computedOpen[r] = Math.max(0, (Number(rm.opening) || 0) + (Number(rm.inbound) || 0) - pOutMap[r] + adj);
                    });
                }
                var opTodayKey = getOperationalToday();
                if (!parsed.days[opTodayKey]) {
                    parsed.days[opTodayKey] = createEmptyDay(opTodayKey, computedOpen);
                } else {
                    var tDayObj = parsed.days[opTodayKey];
                    var tRooms = tDayObj.rooms || {};
                    var sumOpenToday = ROOM_IDS.reduce(function (acc, r) { return acc + (Number(tRooms[r] && tRooms[r].opening) || 0); }, 0);
                    var hasAnyLogOrIn = (tDayObj.stockLogs && tDayObj.stockLogs.length > 0) ||
                        ROOM_IDS.some(function (r) { return (Number(tRooms[r] && tRooms[r].inbound) || 0) > 0; });
                    if (!tDayObj.openingManuallySet && sumOpenToday === 0 && (tDayObj.completed || []).length === 0 && !hasAnyLogOrIn) {
                        ROOM_IDS.forEach(function (r) {
                            if (!tDayObj.rooms[r]) tDayObj.rooms[r] = { opening: 0, inbound: 0 };
                            tDayObj.rooms[r].opening = computedOpen[r];
                        });
                    }
                }
            }
            return migrateState(parsed);
        } catch (e) {
            try {
                var rawBad = window.localStorage && window.localStorage.getItem(STORAGE_KEY);
                if (rawBad) window.localStorage.setItem(STORAGE_KEY + "_corrupt_backup", rawBad);
            } catch (e2) {}
            window.__wmsCorruptWarn = true;
            return createBaselineState();
        }
    }

    var state = loadState();
    if (window.__wmsCorruptWarn) {
        setTimeout(function () {
            toast("Peringatan: data lokal rusak, dimulai dari baseline. Salinan mentah disimpan di penyimpanan cadangan browser.");
        }, 800);
    }
    var quickRoom = "3";
    var quickPallets = 18;
    var quickSplitMode = false;
    var quickPendingId = "";
    var addModalSplitMode = false;
    var editModalSplitMode = false;
    var reportTypeMode = "combined";
    var archiveModalViewMode = "combined";
    var kakaoPreview = { date: TODAY_OPERATIONAL, items: [] };
    var toastTimer = null;
    var activeSmsTarget = null;

    var dispatchSectionFilter = "all";
    var pendingSearchQuery = "";
    var pendingSortBy = "default";
    var pendingSortDir = "asc";
    var pendingCenterFilter = "";
    var mapRouteFilter = "all";


    /* ===== v4.0: IndexedDB utama, localStorage cermin cadangan ===== */
    var idbDb = null, idbReady = false, idbFailed = false, idbWriteTimer = null;
    function idbOpen(cb) {
        if (!window.indexedDB) { idbFailed = true; cb(null); return; }
        try {
            var req = window.indexedDB.open("cold-wms-db", 1);
            req.onupgradeneeded = function () { req.result.createObjectStore("kv"); };
            req.onsuccess = function () { idbDb = req.result; idbReady = true; cb(idbDb); };
            req.onerror = function () { idbFailed = true; cb(null); };
        } catch (e) { idbFailed = true; cb(null); }
    }
    function idbPutState() {
        if (!idbDb) return;
        try {
            var tx = idbDb.transaction("kv", "readwrite");
            tx.objectStore("kv").put(JSON.stringify(state), "state");
        } catch (e) { idbFailed = true; renderStorageStatus(); }
    }
    function idbSchedulePut() {
        if (!idbReady) return;
        clearTimeout(idbWriteTimer);
        idbWriteTimer = setTimeout(idbPutState, 250);
    }
    function initIndexedDb() {
        idbOpen(function (db) {
            if (!db) {
                renderStorageStatus();
                setTimeout(function () { toast("IndexedDB tidak tersedia, aplikasi jalan dari penyimpanan lokal cadangan."); }, 900);
                return;
            }
            try {
                var tx = db.transaction("kv", "readonly");
                var getReq = tx.objectStore("kv").get("state");
                getReq.onsuccess = function () {
                    var raw = getReq.result;
                    if (raw) {
                        try {
                            var fromIdb = migrateState(JSON.parse(raw));
                            if (isValidStateObj(fromIdb) && (Number(fromIdb._savedAt) || 0) > (Number(state._savedAt) || 0)) {
                                state = fromIdb;
                                try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
                                renderAll();
                            } else { idbPutState(); }
                        } catch (e) { idbPutState(); }
                    } else {
                        /* Migrasi pertama: data localStorage lama ditulis ke IndexedDB. */
                        idbPutState();
                    }
                    renderStorageStatus();
                };
                getReq.onerror = function () { idbFailed = true; renderStorageStatus(); };
            } catch (e) { idbFailed = true; renderStorageStatus(); }
        });
    }
    function renderStorageStatus() {
        setText("storage-status", idbReady ? "IndexedDB aktif" : (idbFailed ? "Penyimpanan cadangan" : "Menyiapkan penyimpanan…"));
        setText("queue-count", "Antrean offline: " + ((state.changeQueue || []).length));
        var btn = el("btn-undo-last");
        if (btn) {
            btn.disabled = !lastUndo;
            btn.textContent = lastUndo ? ("Urungkan: " + lastUndo.summary) : "Urungkan";
        }
        var box = el("audit-list");
        if (box) {
            var items = (state.auditTrail || []).slice(0, 5);
            box.innerHTML = items.length ? items.map(function (a) {
                return '<div class="flex justify-between gap-2"><span class="truncate">' + esc(a.summary) + '</span><span class="font-mono shrink-0">' + esc(a.time) + '</span></div>';
            }).join("") : '<div>Belum ada perubahan tercatat.</div>';
        }
    }
    /* Undo satu langkah + audit trail + antrean offline */
    var lastUndo = null;
    function snapshotState() { return JSON.stringify(state); }
    function recordMutation(action, summary, snapshotBefore) {
        var now = new Date();
        var entry = { id: uid("chg-"), at: now.toISOString(), time: nowHHMM(), action: action, summary: summary, date: state.date };
        if (!Array.isArray(state.auditTrail)) state.auditTrail = [];
        if (!Array.isArray(state.changeQueue)) state.changeQueue = [];
        state.auditTrail.unshift(entry);
        state.auditTrail = state.auditTrail.slice(0, 50);
        state.changeQueue.push(entry);
        state.changeQueue = state.changeQueue.slice(-200);
        if (snapshotBefore) lastUndo = { action: action, summary: summary, snapshot: snapshotBefore };
        renderStorageStatus();
    }
    function undoLastMutation() {
        if (!lastUndo) { toast("Tidak ada aksi yang bisa diurungkan."); return; }
        var summary = lastUndo.summary;
        var auditKeep = state.auditTrail || [], queueKeep = state.changeQueue || [];
        try { state = migrateState(JSON.parse(lastUndo.snapshot)); } catch (e) { toast("Urungkan gagal, data tetap seperti sekarang."); return; }
        state.auditTrail = auditKeep; state.changeQueue = queueKeep;
        lastUndo = null;
        recordMutation("undo", "Urungkan: " + summary, null);
        saveState(); renderAll(); renderStorageStatus();
        toast("Diurungkan: " + summary);
    }
    /* Buka CamScanner. Android: intent URL berpaket dengan fallback Play
       Store (Chrome menghormati S.browser_fallback_url; WebView APK lewat
       AndroidBridge.openExternal, MainActivity membuka launch intent
       paketnya langsung dan hanya memakai fallback bila paket tidak
       terpasang). Bukan Android: halaman Play Store. */
    function openCamScanner() {
        var isAndroid = /Android/i.test((window.navigator && navigator.userAgent) || "");
        if (!isAndroid) {
            window.open(CAMSCANNER_PLAY_URL, "_blank", "noopener");
            return CAMSCANNER_PLAY_URL;
        }
        if (window.AndroidBridge && typeof window.AndroidBridge.openExternal === "function") {
            try {
                window.AndroidBridge.openExternal(CAMSCANNER_INTENT_URL);
                return CAMSCANNER_INTENT_URL;
            } catch (e) { /* jatuh ke navigasi intent biasa */ }
        }
        window.location.href = CAMSCANNER_INTENT_URL;
        return CAMSCANNER_INTENT_URL;
    }

    var lastSaveWarnAt = 0;
    function saveState() {
        state.schemaVersion = SCHEMA_VERSION;
        state._savedAt = Date.now();
        idbSchedulePut();
        try {
            if (window.localStorage) {
                window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
                return true;
            }
        } catch (e) {
            var now = Date.now();
            if (now - lastSaveWarnAt > 60000) {
                lastSaveWarnAt = now;
                try { toast("Peringatan: penyimpanan penuh: data TIDAK tersimpan. Ekspor backup lalu hapus arsip lama."); } catch (e2) {}
            }
            return false;
        }
        return false;
    }

    function dayHasActivityOrStock(dayObj) {
        if (!dayObj) return false;
        if ((dayObj.completed && dayObj.completed.length > 0) || (dayObj.pending && dayObj.pending.length > 0) || (dayObj.stockLogs && dayObj.stockLogs.length > 0)) return true;
        if (dayObj.rooms) {
            return ROOM_IDS.some(function (r) {
                var rm = dayObj.rooms[r];
                return rm && ((Number(rm.opening) || 0) > 0 || (Number(rm.inbound) || 0) > 0);
            });
        }
        return false;
    }

    function getCarryoverOpenMapForDate(targetDate) {
        var keys = Object.keys((state && state.days) || {}).filter(function (k) { return k < targetDate; }).sort().reverse();
        for (var i = 0; i < keys.length; i++) {
            var prevKey = keys[i];
            var prevDay = state.days[prevKey];
            if (prevDay && prevDay.rooms && dayHasActivityOrStock(prevDay)) {
                var sumPrev = calcSummary(prevDay);
                var openMap = {};
                ROOM_IDS.forEach(function (r) {
                    openMap[r] = Math.max(0, sumPrev.roomStats[r] ? sumPrev.roomStats[r].closeP : 0);
                });
                return openMap;
            }
        }
        return { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "6": 0 };
    }

    function cascadeCarryoverFrom(sourceDate) {
        var keys = Object.keys((state && state.days) || {}).filter(function (k) { return k > sourceDate; }).sort();
        keys.forEach(function (nextKey) {
            var nextDay = state.days[nextKey];
            if (!nextDay) return;
            var freshMap = getCarryoverOpenMapForDate(nextKey);
            if (!freshMap) return;
            if (nextDay.openingManuallySet) return;
            var hasOwnMovement = (nextDay.completed && nextDay.completed.length > 0) ||
                (nextDay.pending && nextDay.pending.length > 0) ||
                (nextDay.stockLogs && nextDay.stockLogs.length > 0);
            var sumIn = ROOM_IDS.reduce(function (a, r) { return a + (Number(nextDay.rooms && nextDay.rooms[r] && nextDay.rooms[r].inbound) || 0); }, 0);
            if (!hasOwnMovement && sumIn === 0) {
                ROOM_IDS.forEach(function (r) {
                    if (!nextDay.rooms[r]) nextDay.rooms[r] = { opening: 0, inbound: 0 };
                    nextDay.rooms[r].opening = freshMap[r];
                });
            }
        });
    }

    function getDay(dateKey) {
        var dk = dateKey || state.date || TODAY_OPERATIONAL;
        if (!state.days || typeof state.days !== "object") state.days = {};
        if (!state.days[dk] || typeof state.days[dk] !== "object") {
            state.days[dk] = createEmptyDay(dk, getCarryoverOpenMapForDate(dk));
        }
        var d = state.days[dk];
        if (!d.rooms) d.rooms = createEmptyDay(dk, null).rooms;
        if (!d.shiftSheet || typeof d.shiftSheet !== "object") {
            d.shiftSheet = createDefaultShiftSheet();
        } else {
            var defS = createDefaultShiftSheet();
            SHIFT_SHEET_ROWS.forEach(function (rw) {
                if (!d.shiftSheet[rw.key]) d.shiftSheet[rw.key] = defS[rw.key];
            });
        }
        if (!Array.isArray(d.completed)) d.completed = [];
        if (!Array.isArray(d.pending)) d.pending = [];
        if (!Array.isArray(d.cancelled)) d.cancelled = [];
        if (!Array.isArray(d.stockLogs)) d.stockLogs = [];
        if (!d.verification) d.verification = createEmptyDay(dk, null).verification;
        return d;
    }

    function getOtherLabel() {
        return (state.otherLabel && state.otherLabel.trim()) || "Lainnya";
    }

    function formatRoom(r) {
        if (!r || r === "unset") return "Belum Ditentukan";
        if (r === "other") return getOtherLabel();
        return "Kamar " + r;
    }

    function formatGradeLabel(g) {
        if (!g || g === "백" || g === "백색" || g === "백색 (Putih)") return "백색 (Putih)";
        if (g === "청" || g === "청색" || g === "청색 (Biru)") return "청색 (Biru)";
        return g;
    }

    function calcSummary(dayObj) {
        var d = dayObj || getDay(state.date);
        var sh = d.shiftSheet || createDefaultShiftSheet();
        var nightBlue = Number(sh.nightProd && sh.nightProd.blue) || 0;
        var nightWhite = Number(sh.nightProd && sh.nightProd.white) || 0;
        var dayBlue = Number(sh.dayProd && sh.dayProd.blue) || 0;
        var dayWhite = Number(sh.dayProd && sh.dayProd.white) || 0;

        var nightProdTotal = nightBlue + nightWhite;
        var dayProdTotal = dayBlue + dayWhite;
        var shiftProdBlue = nightBlue + dayBlue;
        var shiftProdWhite = nightWhite + dayWhite;
        var shiftProdTotal = shiftProdBlue + shiftProdWhite;
        var shiftColdOutTotal = (Number(sh.coldOut && sh.coldOut.blue) || 0) + (Number(sh.coldOut && sh.coldOut.white) || 0);

        var roomOutMap = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "6": 0 };
        var otherOut = 0;
        var unsetOut = 0;

        (d.completed || []).forEach(function (it) {
            var allocs = getItemAllocations(it);
            allocs.forEach(function (al) {
                if (ROOM_IDS.indexOf(al.room) !== -1) {
                    roomOutMap[al.room] += al.pallets;
                } else if (al.room === "other") {
                    otherOut += al.pallets;
                } else {
                    unsetOut += al.pallets;
                }
            });
        });

        var roomStats = {};
        var totalOpening = 0, roomInboundSum = 0, totalP3Out = 0, totalAdjSum = 0, totalClosing = 0;

        ROOM_IDS.forEach(function (r) {
            var rm = (d.rooms && d.rooms[r]) || { opening: 0, inbound: 0 };
            var openP = Number(rm.opening) || 0;
            var inP = Number(rm.inbound) || 0;
            var outP = roomOutMap[r] || 0;
            var adjP = (d.stockLogs || []).reduce(function (acc, lg) {
                return lg.room === r ? acc + (Number(lg.delta) || 0) : acc;
            }, 0);
            var closeP = openP + inP - outP + adjP;
            roomStats[r] = { openP: openP, inP: inP, outP: outP, adjP: adjP, closeP: closeP };
            totalOpening += openP;
            roomInboundSum += inP;
            totalP3Out += outP;
            totalAdjSum += adjP;
            totalClosing += closeP;
        });

        var unallocatedShiftIn = Math.max(0, shiftProdTotal - roomInboundSum);
        var effectiveInbound = roomInboundSum + unallocatedShiftIn;
        var dispatchAllOut = totalP3Out + otherOut + unsetOut;
        var effectiveAllOut = Math.max(dispatchAllOut, shiftColdOutTotal);
        var effectiveClosing = totalClosing + unallocatedShiftIn - unsetOut - otherOut - Math.max(0, shiftColdOutTotal - dispatchAllOut);

        return {
            roomStats: roomStats,
            totalOpening: totalOpening,
            roomInboundSum: roomInboundSum,
            nightProdTotal: nightProdTotal,
            dayProdTotal: dayProdTotal,
            shiftProdBlue: shiftProdBlue,
            shiftProdWhite: shiftProdWhite,
            shiftProdTotal: shiftProdTotal,
            totalInbound: effectiveInbound,
            totalP3Out: totalP3Out,
            totalAdjSum: totalAdjSum,
            otherOut: otherOut,
            unsetOut: unsetOut,
            totalAllOut: effectiveAllOut,
            totalClosing: effectiveClosing
        };
    }

    function autoSyncColdOutFromCompleted(dayObj) {
        var dObj = dayObj || getDay(state.date);
        var blueOut = 0;
        var whiteOut = 0;
        (dObj.completed || []).forEach(function (c) {
            var p = getTotalItemPallets(c);
            if ((c.grade || "").indexOf("청") !== -1) blueOut += p;
            else whiteOut += p;
        });
        dObj.shiftSheet.coldOut = { blue: blueOut, white: whiteOut };
    }

    function getOverdueMinutes(schedTime) {
        if (state.date !== getOperationalToday()) return 0;
        if (!schedTime || schedTime === "Rutin") return 0;
        var schedMin = parseClockMinutes(schedTime);
        var nowMin = parseClockMinutes(nowHHMM());
        if (schedMin === null || nowMin === null) return 0;
        return Math.max(0, nowMin - schedMin);
    }

    function toast(msg) {
        setText("ios-toast-msg", msg);
        showEl("ios-toast", true);
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { showEl("ios-toast", false); }, 3400);
    }

    function copyText(txt, okMsg) {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(txt).catch(function () {});
            }
        } catch (e) {}
        var ta = document.createElement("textarea");
        ta.value = txt;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand("copy");
            if (okMsg) toast(okMsg);
        } catch (e) {
            if (okMsg) toast("Salinan disiapkan.");
        }
        document.body.removeChild(ta);
    }

    function downloadFile(filename, content, mime) {
        try {
            var blob = new Blob([content], { type: mime });
            var url = URL.createObjectURL(blob);
            var a = document.createElement("a");
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            setTimeout(function () {
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }, 250);
        } catch (e) {
            toast("Ekspor berkas tidak didukung di mode pratinjau ini.");
        }
    }

    function switchTab(tabName) {
        document.querySelectorAll(".tab-panel").forEach(function (sec) {
            var isTarget = sec.id === "tab-" + tabName;
            sec.classList.toggle("hidden", !isTarget);
            sec.classList.remove("ios-tab-anim");
            if (isTarget) {
                void sec.offsetWidth;
                sec.classList.add("ios-tab-anim");
            }
        });
        document.querySelectorAll(".dock-tab").forEach(function (btn) {
            var active = btn.dataset.tab === tabName;
            btn.classList.toggle("bg-white/20", active);
            btn.classList.toggle("text-white", active);
            btn.classList.toggle("border-white/25", active);
            btn.classList.toggle("text-slate-300", !active);
            btn.classList.toggle("border-transparent", !active);
        });
        window.scrollTo(0, 0);
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
    }

    function changeDate(newDate) {
        if (!newDate || !/^\d{4}-\d{2}-\d{2}$/.test(newDate) || newDate === state.date) return;
        if (!state.days[newDate]) {
            state.days[newDate] = createEmptyDay(newDate, getCarryoverOpenMapForDate(newDate));
        }
        state.date = newDate;
        pendingCenterFilter = "";
        var dObj = getDay(newDate);
        quickPendingId = dObj.pending[0] ? dObj.pending[0].id : "";
        saveState();
        renderAll();
        toast("Tanggal operasional: " + newDate);
    }

    function shiftDate(deltaDays) {
        var p = state.date.split("-").map(Number);
        var dt = new Date(p[0], (p[1] || 1) - 1, (p[2] || 1) + deltaDays);
        var nextStr = dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
        changeDate(nextStr);
    }

    /* Converts Korean 상차 time expressions (오전/오후 + ~range) into 24-hour HH:MM */
    function parseKoreanLoadTime(line) {
        var s = String(line || "").trim();
        if (!s || /하차/.test(s)) return null;
        if (/Rutin|정기/i.test(s)) return "Rutin";

        var m = s.match(/(오전|오후)?\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/);
        if (m) {
            var period = m[1] || "";
            var hr = parseInt(m[2], 10);
            var min = m[3] ? parseInt(m[3], 10) : 0;
            if (period === "오후" && hr < 12) hr += 12;
            if (period === "오전" && hr === 12) hr = 0;
            hr = Math.max(0, Math.min(23, hr));
            min = Math.max(0, Math.min(59, min));
            return String(hr).padStart(2, "0") + ":" + String(min).padStart(2, "0");
        }

        var hhmm = s.match(/\b(\d{1,2}:\d{2})\b/);
        if (hhmm) {
            var parts = hhmm[1].split(":");
            return String(parseInt(parts[0], 10)).padStart(2, "0") + ":" + parts[1];
        }
        return null;
    }

    /* Parses multi-line KakaoTalk route blocks into clean rit objects */
    function parseKakaoScheduleText(rawText, fallbackDate) {
        var text = String(rawText || "");
        var detectedDate = fallbackDate || state.date;

        var dateHeaderMatch = text.match(/(?:(\d{4})[-/.년\s]+)?(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
        if (dateHeaderMatch) {
            var yr = dateHeaderMatch[1] ? parseInt(dateHeaderMatch[1], 10) : (parseInt(String(fallbackDate || TODAY_OPERATIONAL).slice(0, 4), 10) || 2026);
            var mo = String(parseInt(dateHeaderMatch[2], 10)).padStart(2, "0");
            var da = String(parseInt(dateHeaderMatch[3], 10)).padStart(2, "0");
            detectedDate = yr + "-" + mo + "-" + da;
        }

        var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
        var blocks = [];
        var currentBlock = null;
        var routeHeaderRegex = /^(?:음성\s*)?3공장\s*(?:->|→|>|-|–|—|~)\s*(.+)$/;

        lines.forEach(function (line) {
            if (/배차\s*정보/.test(line) && !routeHeaderRegex.test(line)) {
                return;
            }
            var rMatch = line.match(routeHeaderRegex);
            if (rMatch) {
                if (currentBlock) blocks.push(currentBlock);
                currentBlock = {
                    center: String(rMatch[1] || "").trim() || "센터미정",
                    lines: []
                };
            } else if (currentBlock) {
                currentBlock.lines.push(line);
            }
        });
        if (currentBlock) blocks.push(currentBlock);

        var plateRegex = /(?:[가-힣]{2}\d{2}|\d{3})[가-힣]\d{4}/;
        var phoneRegex = /010[-.\s]?\d{3,4}[-.\s]?\d{4}/;
        var items = [];

        blocks.forEach(function (blk, idx) {
            var plate = "";
            var driver = "";
            var phone = "";
            var schedTime = "";
            var candidateNames = [];

            blk.lines.forEach(function (ln) {
                var phM = ln.match(phoneRegex);
                if (phM && !phone) {
                    phone = phM[0].replace(/\s+/g, "");
                    return;
                }
                if (/하차/.test(ln) && !/상차/.test(ln)) {
                    return;
                }
                var tVal = parseKoreanLoadTime(ln);
                if (tVal && !schedTime) {
                    schedTime = tVal;
                    return;
                }
                var plM = ln.match(plateRegex);
                if (plM && !plate) {
                    plate = plM[0];
                    var leftover = ln.replace(plM[0], "").trim();
                    if (/^[가-힣]{2,5}$/.test(leftover)) candidateNames.push(leftover);
                    return;
                }
                if (/^[가-힣]{2,5}$/.test(ln)) {
                    candidateNames.push(ln);
                }
            });

            if (candidateNames.length > 0) driver = candidateNames[0];
            if (!driver) driver = "-";
            if (!plate) plate = "차량미정";
            if (!schedTime) schedTime = "Rutin";

            items.push({
                id: uid("p-kt-") + "-" + idx,
                schedTime: schedTime,
                actualTime: "",
                center: blk.center,
                plate: plate,
                driver: driver,
                phone: phone,
                room: "unset",
                pallets: PALLETS_PER_RIT,
                grade: "백색 (Putih)",
                rit: "Rit " + (idx + 1),
                note: "KakaoTalk"
            });
        });

        return { date: detectedDate, items: items };
    }

    function buildReportText(dayObj, mode) {
        var dObj = dayObj || getDay(state.date);
        var m = mode || reportTypeMode || "combined";
        var sum = calcSummary(dObj);
        var v = dObj.verification || {};
        var sh = dObj.shiftSheet || createDefaultShiftSheet();
        var titleTag = m === "culgo"
            ? "LAPORAN 출고"
            : (m === "ibgo" ? "LAPORAN 입고" : "LAPORAN HARIAN GABUNGAN (입고 + 출고)");

        var lines = [
            "[(주) 아이스푸드앤바인 · 출고팀 · 음성3공장]",
            titleTag,
            "Tanggal: " + dObj.date + " | Status: " + (v.status || "Draft"),
            "Petugas Shift: " + (v.worker || "리즈키") + " | Penanggung Jawab: " + (v.supervisor || "과장님 / 이주용")
        ];
        if (v.note) lines.push("Catatan Verifikasi: " + v.note);
        lines.push("");

        if (m === "combined" || m === "ibgo") {
            lines.push("[REKAP PRODUKSI & STOK SHIFT (청 / 백)]");
            SHIFT_SHEET_ROWS.forEach(function (rw) {
                var cell = sh[rw.key] || { blue: "", white: "" };
                var bVal = cell.blue !== "" && cell.blue !== null ? Number(cell.blue) : 0;
                var wVal = cell.white !== "" && cell.white !== null ? Number(cell.white) : 0;
                lines.push("- " + rw.kr + " (" + rw.idLabel + "): 청 " + bVal + " P | 백 " + wVal + " P (Total: " + (bVal + wVal) + " P)");
            });
            lines.push("");
            lines.push("[RINGKASAN 입고 (PRODUKSI MASUK)]");
            lines.push("Stock Awal: " + sum.totalOpening + " P | Masuk (입고): " + sum.totalInbound + " P | Sisa Fisik: " + sum.totalClosing + " P");
            ROOM_IDS.forEach(function (r) {
                var st = sum.roomStats[r];
                if (st.openP > 0 || st.inP > 0 || st.adjP !== 0 || st.closeP !== 0) {
                    lines.push("- Kamar " + r + ": Awal " + st.openP + " P | Masuk " + st.inP + " P | Keluar " + st.outP + " P | Kor " + st.adjP + " P => Sisa " + st.closeP + " P");
                }
            });
            var ibLogs = (dObj.stockLogs || []).filter(function (lg) {
                return lg.kind === "ibgo" || lg.kind === "koreksi" || lg.kind === "opname" || (lg.label || "").indexOf("입고") !== -1;
            });
            if (ibLogs.length > 0) {
                lines.push("", "[RIWAYAT INPUT 입고 & KOREKSI STOK]");
                ibLogs.forEach(function (lg, idx) { lines.push((idx + 1) + ". [" + lg.time + "] " + lg.label); });
            }
            lines.push("");
        }

        if (m === "combined" || m === "culgo") {
            var k3Out = sum.roomStats["3"].outP;
            var k4Out = sum.roomStats["4"].outP;
            var otherOutAll = sum.roomStats["1"].outP + sum.roomStats["2"].outP + sum.roomStats["5"].outP + sum.roomStats["6"].outP + sum.otherOut;
            lines.push("[RINGKASAN 출고 (DISPATCH)]");
            lines.push("Total Keluar (출고): " + sum.totalAllOut + " P (K3: " + k3Out + " P · K4: " + k4Out + " P · " + getOtherLabel() + ": " + otherOutAll + " P)");
            lines.push("Progres Rit: " + dObj.completed.length + " / " + (dObj.completed.length + dObj.pending.length) + " Rit (1 Rit = 18 P)");
            lines.push("", "[REALISASI MUAT SELESAI (출고)]");
            if (dObj.completed.length === 0) {
                lines.push("- Belum ada muatan selesai.");
            } else {
                dObj.completed.forEach(function (c, i) {
                    var totP = getTotalItemPallets(c);
                    var rmTxt = formatItemRoomSummary(c);
                    var lType = (c.loadType && c.loadType !== "출고") ? " · " + c.loadType : "";
                    var iss = (c.issueTag && c.issueTag !== "Normal") || c.issueRemark
                        ? " [" + (c.issueTag && c.issueTag !== "Normal" ? c.issueTag : "") + (c.issueRemark ? ": " + c.issueRemark : "") + "]"
                        : "";
                    lines.push((i + 1) + ". [" + (c.actualTime || c.schedTime) + "] " + c.center + " | " + c.plate + " (" + c.driver + (c.phone ? " / " + c.phone : "") + ") : " + totP + " P (" + rmTxt + " · " + (c.sku || "쿠팡 350") + " " + formatGradeLabel(c.grade) + lType + ")" + iss);
                });
            }
            if (dObj.pending.length > 0) {
                lines.push("", "[SISA ANTREAN 출고]");
                dObj.pending.forEach(function (p) {
                    lines.push("- [" + p.schedTime + "] " + p.center + " | " + p.plate + " (" + p.driver + ") · " + getTotalItemPallets(p) + " P (" + formatItemRoomSummary(p) + ")");
                });
            }
        }

        return lines.join("\n").trim();
    }

    function getFilteredAndSortedPending(dObj) {
        var list = (dObj.pending || []).slice();

        if (dispatchSectionFilter === "delayed") {
            list = list.filter(function (it) {
                return Boolean(it.isDelayed || getOverdueMinutes(it.schedTime) > 0);
            });
        }
        if (pendingCenterFilter) {
            list = list.filter(function (it) { return (it.center || "") === pendingCenterFilter; });
        }
        var q = (pendingSearchQuery || "").trim().toLowerCase();
        if (q) {
            list = list.filter(function (it) {
                var roomTxt = formatItemRoomSummary(it).toLowerCase();
                var hay = [
                    it.plate || "", it.driver || "", it.center || "", it.phone || "",
                    it.schedTime || "", it.rit || "", roomTxt, "k" + (it.room || "")
                ].join(" ").toLowerCase();
                return hay.indexOf(q) !== -1;
            });
        }

        if (pendingSortBy === "center") {
            list.sort(function (a, b) {
                var cmp = (a.center || "").trim().localeCompare((b.center || "").trim(), "ko");
                if (cmp === 0) {
                    var va = parseClockMinutes(a.schedTime);
                    var vb = parseClockMinutes(b.schedTime);
                    cmp = (va === null ? 9999 : va) - (vb === null ? 9999 : vb);
                }
                return pendingSortDir === "asc" ? cmp : -cmp;
            });
        } else if (pendingSortBy === "time") {
            list.sort(function (a, b) {
                var ta = parseClockMinutes(a.schedTime);
                var tb = parseClockMinutes(b.schedTime);
                if (ta === null && tb === null) return (a.center || "").localeCompare(b.center || "", "ko");
                if (ta === null) return 1;
                if (tb === null) return -1;
                var cmp = ta - tb;
                return pendingSortDir === "asc" ? cmp : -cmp;
            });
        }
        return list;
    }

    function updateSearchSortToolbarUI(totalCount, shownCount) {
        setVal("pending-search-input", pendingSearchQuery);
        showEl("pending-search-clear", Boolean((pendingSearchQuery || "").trim()));

        var btnC = el("sort-btn-center");
        var btnT = el("sort-btn-time");
        setText("sort-dir-center", pendingSortBy === "center" ? (pendingSortDir === "asc" ? "A-Z" : "Z-A") : "A-Z");
        setText("sort-dir-time", pendingSortBy === "time" ? (pendingSortDir === "asc" ? "Awal" : "Akhir") : "Awal");

        if (btnC) {
            btnC.className = "btn-fit inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl border text-[10.5px] font-bold " +
                (pendingSortBy === "center" ? "border-sky-600 bg-sky-600 text-white shadow-xs" : "border-white/80 bg-white/70 text-slate-700");
        }
        if (btnT) {
            btnT.className = "btn-fit inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl border text-[10.5px] font-bold " +
                (pendingSortBy === "time" ? "border-sky-600 bg-sky-600 text-white shadow-xs" : "border-white/80 bg-white/70 text-slate-700");
        }

        var hasFilter = Boolean((pendingSearchQuery || "").trim() || pendingCenterFilter || pendingSortBy !== "default");
        showEl("sort-btn-reset", hasFilter);

        if (pendingCenterFilter) {
            setText("pending-filter-chip-label", pendingCenterFilter);
            showEl("pending-filter-chip-row", true);
        } else {
            showEl("pending-filter-chip-row", false);
        }

        setText("pending-pill", shownCount !== totalCount ? (shownCount + " / " + totalCount + " Rit") : (totalCount + " Rit"));
    }

    /* Teruskan ringkasan hari operasional ke semua varian App Widget
       native lewat AndroidBridge -> SharedPreferences. Isi utama sisa
       truk/rit + truk berikutnya. Estimasi jam datang diturunkan dari
       schedTime antrean (jam 상차/jadwal tiba di aplikasi), bukan GPS:
       labelnya selalu "±" untuk jadwal mendatang, "lewat" untuk jadwal
       lampau, dan "belum ada" untuk Rutin/tanpa jam. Nomor HP supir
       tidak diteruskan ke widget layar utama. Selalu hari operasional,
       bukan tanggal arsip. Di web tanpa bridge, diam saja. */
    var lastWidgetSignature = "";
    function widgetEtaLabel(item, now) {
        if (!item) return "Antrean hari ini selesai";
        var mins = parseClockMinutes(item.schedTime);
        if (mins === null) return "Estimasi belum ada · jadwal " + (item.schedTime || "Rutin");
        var nowMins = now.getHours() * 60 + now.getMinutes();
        var diff = mins - nowMins;
        var hhmm = String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0");
        function dur(abs) {
            if (abs < 60) return abs + "m";
            return Math.floor(abs / 60) + "j" + (abs % 60 ? " " + (abs % 60) + "m" : "");
        }
        if (diff > 0) return "Estimasi ±" + hhmm + " · " + dur(diff) + " lagi";
        if (diff === 0) return "Estimasi ±" + hhmm + " · sekarang";
        return "Jadwal " + hhmm + " · lewat " + dur(-diff);
    }
    function publishWidgetData() {
        try {
            if (!window.AndroidBridge || typeof window.AndroidBridge.updateWidgetData !== "function") return;
            var today = getOperationalToday();
            var dObj = getDay(today);
            var sum = calcSummary(dObj);
            var done = (dObj.completed || []).length;
            var pending = (dObj.pending || []).map(function (it, idx) {
                return { it: it, idx: idx, mins: parseClockMinutes(it.schedTime) };
            }).sort(function (a, b) {
                if (a.mins === null && b.mins === null) return a.idx - b.idx;
                if (a.mins === null) return 1;
                if (b.mins === null) return -1;
                return (a.mins - b.mins) || (a.idx - b.idx);
            }).map(function (x) { return x.it; });
            var pend = pending.length;
            var now = new Date();
            var pad = function (n) { return String(n).padStart(2, "0"); };
            var tanggal = pad(now.getDate()) + "/" + pad(now.getMonth() + 1) + "/" + now.getFullYear();
            var jam = pad(now.getHours()) + ":" + pad(now.getMinutes());
            var next = pending[0] || null;
            var queue = pending.slice(0, 4).map(function (it) {
                var mins = parseClockMinutes(it.schedTime);
                return {
                    timeLabel: mins === null ? (it.schedTime || "Rutin")
                        : String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0"),
                    center: it.center || "",
                    plate: it.plate || "",
                    driver: it.driver || "",
                    pallets: getTotalItemPallets(it)
                };
            });
            /* Cuaca Eumseong dari sky.js untuk background adegan
               widget (langit + forklift-truk). live hanya bila fetch
               terakhir berhasil baru-baru ini; selain itu cache. */
            var wxState = (window.ColdWmsWeather && window.ColdWmsWeather.getState)
                ? window.ColdWmsWeather.getState() : null;
            var wx = wxState && wxState.weather ? wxState.weather : null;
            function wxMinutes(iso, fallback) {
                var m = iso ? /T(\d{2}):(\d{2})/.exec(iso) : null;
                return m ? Number(m[1]) * 60 + Number(m[2]) : fallback;
            }
            var weatherPayload = wx ? {
                code: wx.code, isDay: wx.isDay, cloud: wx.cloud,
                precip: wx.precip, wind: wx.wind,
                sunriseMin: wxMinutes(wx.sunrise, 456),
                sunsetMin: wxMinutes(wx.sunset, 1038),
                at: wx.at,
                live: Boolean(wxState.lastFetchAt && wx.at === wxState.lastFetchAt
                    && (Date.now() - wx.at) < 15 * 60 * 1000)
            } : null;
            var payload = {
                sisaFisik: Math.round(Number(sum.totalClosing) || 0),
                sisaTruk: pend,
                ritSelesai: done,
                ritTotal: done + pend,
                tanggal: tanggal,
                diperbarui: jam,
                nextCenter: next ? (next.center || "") : "",
                nextPlate: next ? (next.plate || "") : "",
                nextDriver: next ? (next.driver || "") : "",
                nextEtaLabel: widgetEtaLabel(next, now),
                nextDetail: next ? [next.plate || "", next.driver || "",
                    getTotalItemPallets(next) + "P", formatItemRoomSummary(next)]
                    .filter(Boolean).join(" · ") : "",
                queue: queue,
                weather: weatherPayload
            };
            var signature = JSON.stringify(payload);
            if (signature === lastWidgetSignature) return;
            lastWidgetSignature = signature;
            window.AndroidBridge.updateWidgetData(signature);
        } catch (e) { /* widget gagal tidak boleh mengganggu aplikasi */ }
    }

    function renderHeaderAndWidgets() {
        var dObj = getDay(state.date);
        var sum = calcSummary(dObj);
        var lbl = getOtherLabel();
        var k3Out = sum.roomStats["3"].outP;
        var k4Out = sum.roomStats["4"].outP;
        var otherRoomsOut = sum.roomStats["1"].outP + sum.roomStats["2"].outP + sum.roomStats["5"].outP + sum.roomStats["6"].outP + sum.otherOut;

        var p = (state.date || getOperationalToday()).split("-").map(Number);
        var dt = new Date(p[0] || 2026, (p[1] || 11) - 1, p[2] || 20);
        var dow = isNaN(dt.getDay()) ? 5 : dt.getDay();
        setText("day-name-pill", DAY_KR[dow] + " · " + DAY_ID[dow]);
        setVal("active-date-input", state.date);

        var isNonToday = state.date !== getOperationalToday();
        showEl("date-guard-banner", isNonToday);
        if (isNonToday) {
            setText("date-guard-text", "Mode Arsip (" + state.date + "): Hati-hati saat mengubah data tanggal lampau.");
        }

        var doneCnt = dObj.completed.length;
        var pendCnt = dObj.pending.length;
        var totCnt = doneCnt + pendCnt;
        var pct = totCnt > 0 ? Math.round((doneCnt / totCnt) * 100) : 0;

        setText("di-status-text", "Antrean: " + pendCnt + " Rit · Stok: " + sum.totalClosing + " P");
        setText("di-rit-pill", "Rit " + doneCnt + "/" + totCnt);
        var dot = el("di-dot");
        if (dot) dot.className = "w-2 h-2 rounded-full " + (pendCnt > 0 ? "bg-amber-400 shadow-[0_0_8px_#fbbf24]" : "bg-emerald-400 shadow-[0_0_8px_#34d399]");

        setText("w-opening", sum.totalOpening + " P");
        var otherOpenSum = sum.roomStats["1"].openP + sum.roomStats["2"].openP + sum.roomStats["5"].openP + sum.roomStats["6"].openP;
        setHTML("w-opening-sub", '<div class="whitespace-nowrap">K3: ' + sum.roomStats["3"].openP + 'P · K4: ' + sum.roomStats["4"].openP + 'P</div><div class="whitespace-nowrap">K1·K2·K5·K6: ' + otherOpenSum + 'P</div>');
        setText("w-inbound", sum.totalInbound + " P");
        var unallocManualIn = Math.max(0, sum.roomInboundSum - sum.shiftProdTotal);
        var dispWhiteIn = sum.shiftProdWhite + unallocManualIn;
        setHTML("w-inbound-sub", '<div class="whitespace-nowrap">야간: ' + sum.nightProdTotal + 'P · 주간: ' + sum.dayProdTotal + 'P</div><div class="whitespace-nowrap">청: ' + sum.shiftProdBlue + 'P · 백: ' + dispWhiteIn + 'P</div>');
        setText("w-outbound", sum.totalAllOut + " P");
        setHTML("w-outbound-sub", '<div class="whitespace-nowrap">K3: ' + k3Out + 'P · K4: ' + k4Out + 'P</div><div class="whitespace-nowrap">' + esc(lbl) + ': ' + otherRoomsOut + 'P</div>');
        setText("w-closing", sum.totalClosing + " P");
        var otherCloseSum = sum.roomStats["1"].closeP + sum.roomStats["2"].closeP + sum.roomStats["5"].closeP + sum.roomStats["6"].closeP;
        var negRoomsEarly = ROOM_IDS.filter(function (r) { return sum.roomStats[r].closeP < 0; });
        var closingNeg = negRoomsEarly.length > 0 || sum.totalClosing < 0;
        var closingNumEl = el("w-closing");
        if (closingNumEl) closingNumEl.className = "font-mono kpi-main-val font-extrabold " + (closingNeg ? "text-red-400" : "text-white");
        setHTML("w-closing-sub", '<div class="whitespace-nowrap">K3: ' + sum.roomStats["3"].closeP + 'P · K4: ' + sum.roomStats["4"].closeP + 'P</div><div class="whitespace-nowrap">K1·K2·K5·K6: ' + otherCloseSum + 'P</div>' +
            (closingNeg ? '<div class="whitespace-nowrap font-extrabold text-red-300">' + SVG_ALERT + ' STOK MINUS' + (negRoomsEarly.length ? " di " + negRoomsEarly.map(function (r) { return "K" + r; }).join(", ") : "") + ' — periksa Koreksi Stok!</div>' : ''));

        var thr = Number(state.facilityConfig && state.facilityConfig.lowStockThreshold) || 50;
        var negRooms = ROOM_IDS.filter(function (r) { return sum.roomStats[r].closeP < 0; });
        var lowActiveRooms = ROOM_IDS.filter(function (r) {
            var st = sum.roomStats[r];
            return (st.openP > 0 || st.inP > 0 || st.outP > 0) && st.closeP >= 0 && st.closeP < thr;
        });

        var closingCard = el("w-closing-card");
        var closingTag = el("w-closing-tag");
        if (negRooms.length > 0 || sum.totalClosing < 0) {
            showEl("global-stock-alert", true);
            setText("global-stock-alert-text", "Stok Minus Terdeteksi (" + negRooms.map(function (r) { return "K" + r + ": " + sum.roomStats[r].closeP + " P"; }).join(", ") + "). Periksa Koreksi Stok.");
            if (closingCard) closingCard.className = "bg-gradient-to-br from-red-950/92 to-red-900/92 backdrop-blur-xl text-white kpi-uniform border border-red-300/50 shadow-md";
            if (closingTag) { closingTag.textContent = "MINUS!"; closingTag.className = "text-red-300 font-black whitespace-nowrap"; }
        } else if (lowActiveRooms.length > 0) {
            showEl("global-stock-alert", true);
            setText("global-stock-alert-text", "Stok Menipis (<" + thr + " P): " + lowActiveRooms.map(function (r) { return "K" + r + " (" + sum.roomStats[r].closeP + " P)"; }).join(", "));
            if (closingCard) closingCard.className = "lg-dark-card text-white kpi-uniform border-amber-300/50";
            if (closingTag) { closingTag.textContent = "현재고"; closingTag.className = "text-amber-300 font-extrabold whitespace-nowrap"; }
        } else {
            showEl("global-stock-alert", false);
            if (closingCard) closingCard.className = "lg-dark-card text-white kpi-uniform";
            if (closingTag) { closingTag.textContent = "현재고"; closingTag.className = "text-emerald-300 font-extrabold whitespace-nowrap"; }
        }

        setText("prog-pct-badge", doneCnt + " / " + totCnt + " Rit (" + pct + "%)");
        var fill = el("prog-fill");
        if (fill) fill.style.width = pct + "%";

        var dockBadge = el("dock-pending-badge");
        if (dockBadge) {
            dockBadge.textContent = String(pendCnt);
            dockBadge.classList.toggle("hidden", pendCnt <= 0);
        }
        setText("pending-pill", pendCnt + " Rit");
        setText("completed-pill", doneCnt + " Rit");
        setText("cancelled-pill", dObj.cancelled.length + " Rit");

        var needP = dObj.pending.reduce(function (acc, it) {
            return acc + getTotalItemPallets(it);
        }, 0);
        setText("prog-need", needP + " P");
        setText("prog-avail", sum.totalClosing + " P");
        var stPill = el("prog-stock-pill");
        if (stPill) {
            if (sum.totalClosing >= needP && negRooms.length === 0) {
                stPill.textContent = "Stok Aman";
                stPill.className = "font-mono text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/18 border border-white/70 text-emerald-800 whitespace-nowrap shrink-0";
            } else {
                stPill.textContent = "Stok Kurang";
                stPill.className = "font-mono text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-red-500/18 border border-white/70 text-red-800 whitespace-nowrap shrink-0";
            }
        }
        publishWidgetData();
    }

    function renderAdvisor() {
        var dObj = getDay(state.date);
        var sum = calcSummary(dObj);
        var alerts = [];

        setText("ai-mode-pill", state.aiDriveConfig.geminiApiKey ? "AI + Rule" : "Rule-Based");

        dObj.pending.forEach(function (it) {
            var allocs = getItemAllocations(it);
            var shortAlloc = allocs.find(function (al) {
                return ROOM_IDS.indexOf(al.room) !== -1 && al.pallets > sum.roomStats[al.room].closeP;
            });
            if (shortAlloc) {
                alerts.push({
                    item: it,
                    warn: true,
                    title: "Stok Kamar " + shortAlloc.room + " Kurang (" + sum.roomStats[shortAlloc.room].closeP + " P vs " + shortAlloc.pallets + " P)",
                    sub: it.plate + " (" + it.driver + ") → " + it.center + " · Gunakan + Pecah Kamar bila perlu dibagi ke K3 & K4."
                });
            }
            var lateMin = getOverdueMinutes(it.schedTime);
            if (lateMin > 0 || it.isDelayed) {
                alerts.push({
                    item: it,
                    warn: true,
                    title: (it.isDelayed ? "Jadwal Digeser +30m (" + it.schedTime + ")" : "Lewat Jam 상차 (" + it.schedTime + " · +" + lateMin + " mnt)"),
                    sub: it.plate + " (" + it.driver + " · " + (it.phone || "No. belum diisi") + ") → " + it.center
                });
            } else {
                alerts.push({
                    item: it,
                    warn: false,
                    title: "Antrean Aktif: " + it.plate + " → " + it.center,
                    sub: "Jadwal " + (it.schedTime || "Rutin") + " · " + formatItemRoomSummary(it) + " (" + getTotalItemPallets(it) + " P)"
                });
            }
        });

        if (alerts.length === 0) {
            setText("advisor-summary", "Antrean kosong · Siap muat " + sum.totalClosing + " P.");
            setHTML("advisor-list", '<div class="text-xs font-bold text-slate-600">Antrean kosong · Sisa stok siap pakai: <span class="font-mono text-emerald-700">' + sum.totalClosing + ' P</span>.</div>');
            return;
        }
        setText("advisor-summary", alerts.length + " pantauan aktif (" + state.date + ") · Siap hubungi supir.");
        setHTML("advisor-list", alerts.slice(0, 3).map(function (al) {
            var it = al.item;
            var telHref = buildTelHref(it.phone);
            var callBtn = telHref
                ? '<a href="' + telHref + '" class="btn-fit inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11.5px] font-bold shadow-xs" style="padding:10px 8px;">' + SVG_PHONE + ' <span class="truncate">Hubungi Supir</span></a>'
                : '<button type="button" onclick="WMS.openEditModal(\'pending\',\'' + esc(it.id) + '\')" class="btn-fit inline-flex items-center justify-center gap-1.5 rounded-2xl bg-white/75 text-slate-700 text-[11.5px] font-bold" style="padding:10px 8px;">' + SVG_PHONE + ' <span class="truncate">Isi No. Supir</span></button>';

            return '<div class="bg-white/75 backdrop-blur-md rounded-2xl p-2.5 border ' + (al.warn ? 'border-amber-300 bg-amber-50/50' : 'border-white/90') + '">' +
                '<strong class="text-xs text-slate-900 block mb-0.5">' + esc(al.title) + '</strong>' +
                '<p class="text-[11px] text-slate-600 mb-2">' + esc(al.sub) + '</p>' +
                '<div class="grid grid-cols-2 gap-2 mb-2">' +
                    callBtn +
                    '<button type="button" onclick="WMS.openSmsTemplateModal(\'pending\',\'' + esc(it.id) + '\')" class="btn-fit inline-flex items-center justify-center gap-1.5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-[11.5px] font-bold shadow-xs" style="padding:10px 8px;">' + SVG_MSG + ' <span class="truncate">Kirim Pesan</span></button>' +
                '</div>' +
                '<div class="flex flex-wrap gap-1.5">' +
                    '<button type="button" onclick="WMS.openKakaoMapWithCopy(\'' + esc(it.center) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-amber-400/25 text-amber-950 text-[11px] font-extrabold whitespace-nowrap">' + SVG_NAV + ' KakaoMap Rute</button>' +
                    '<button type="button" onclick="WMS.delayPending30(\'' + esc(it.id) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-amber-500/18 text-amber-900 text-[11px] font-bold whitespace-nowrap">' + SVG_CLOCK + ' +30m</button>' +
                    '<button type="button" onclick="WMS.openEditModal(\'pending\',\'' + esc(it.id) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-white/80 text-slate-700 text-[11px] font-bold whitespace-nowrap">' + SVG_EDIT + ' Edit</button>' +
                    '<button type="button" onclick="WMS.cancelPending(\'' + esc(it.id) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-red-500/15 text-red-800 text-[11px] font-bold whitespace-nowrap">' + SVG_CANCEL + ' Cancel</button>' +
                '</div>' +
            '</div>';
        }).join(""));
    }

    function renderQuickConsole() {
        var dObj = getDay(state.date);
        setText("live-clock", nowHHMM());
        setText("q-btn-other", getOtherLabel());

        if (!dObj.pending.some(function (p) { return p.id === quickPendingId; })) {
            quickPendingId = dObj.pending[0] ? dObj.pending[0].id : "";
        }

        var selTruck = null;
        if (dObj.pending.length === 0) {
            setHTML("quick-truck-chips", '<span class="text-[11px] text-slate-300">Antrean kosong.</span>');
        } else {
            setHTML("quick-truck-chips", dObj.pending.map(function (p) {
                var isSel = p.id === quickPendingId;
                if (isSel) selTruck = p;
                var cls = isSel
                    ? "bg-amber-400 text-slate-950 border-amber-200 shadow-sm"
                    : "bg-slate-900/70 text-amber-200 border-slate-400/35";
                return '<button type="button" onclick="WMS.selectQuickTruck(\'' + esc(p.id) + '\')" class="font-mono text-[11.5px] font-bold px-2.5 py-1.5 rounded-xl border whitespace-nowrap ' + cls + '">' +
                    esc((p.plate || "").slice(-4)) + " (" + esc(p.center) + ")</button>";
            }).join(""));
        }

        setText("q-truck-label", selTruck ? selTruck.plate + " → " + selTruck.center : "Belum ada antrean");

        var btnSplitToggle = el("btn-q-split-toggle");
        if (btnSplitToggle) {
            btnSplitToggle.textContent = quickSplitMode ? "Mode 1 Kamar" : "+ Pecah Kamar";
            btnSplitToggle.className = quickSplitMode
                ? "bg-amber-400 border border-amber-200 text-slate-950 px-2 py-0.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap"
                : "bg-amber-400/20 border border-amber-300/45 text-amber-200 px-2 py-0.5 rounded-lg text-[10px] font-extrabold whitespace-nowrap";
        }

        showEl("quick-room-normal-wrap", !quickSplitMode);
        showEl("quick-pallet-normal-wrap", !quickSplitMode);
        showEl("quick-room-split-wrap", quickSplitMode);

        var sumStats = calcSummary(dObj).roomStats;
        if (quickSplitMode) {
            var rA = el("q-split-room-a") ? el("q-split-room-a").value : "3";
            var qA = Math.max(1, Number(el("q-split-qty-a") ? el("q-split-qty-a").value : 3) || 1);
            var rB = el("q-split-room-b") ? el("q-split-room-b").value : "4";
            var qB = Math.max(1, Number(el("q-split-qty-b") ? el("q-split-qty-b").value : 3) || 1);
            var totSplit = qA + qB;
            setText("q-room-label", shortRoomCode(rA) + "(" + qA + "P) + " + shortRoomCode(rB) + "(" + qB + "P)");
            setText("q-split-sum-badge", "Total: " + totSplit + " P");

            var warns = [];
            if (ROOM_IDS.indexOf(rA) !== -1 && qA > sumStats[rA].closeP) warns.push("K" + rA + " sisa " + sumStats[rA].closeP + " P");
            if (ROOM_IDS.indexOf(rB) !== -1 && qB > sumStats[rB].closeP) warns.push("K" + rB + " sisa " + sumStats[rB].closeP + " P");
            if (warns.length > 0) {
                setText("quick-stock-warning", "Peringatan Stok Pecah Kamar: " + warns.join(", ") + ".");
                showEl("quick-stock-warning", true);
            } else {
                showEl("quick-stock-warning", false);
            }
        } else {
            document.querySelectorAll("#quick-room-grid .room-pill").forEach(function (btn) {
                var active = btn.dataset.room === quickRoom;
                var isOther = btn.dataset.room === "other";
                btn.className = "room-pill " + (isOther ? "col-span-2 " : "") + "font-mono text-xs font-extrabold py-2 rounded-xl border whitespace-nowrap " +
                    (active
                        ? (isOther ? "bg-teal-500 border-teal-200 text-white shadow-sm" : "bg-sky-500 border-sky-200 text-white shadow-sm")
                        : "bg-slate-900/65 border-slate-400/35 text-slate-100");
            });
            setText("q-room-label", formatRoom(quickRoom));

            document.querySelectorAll(".pal-pill").forEach(function (btn) {
                var active = Number(btn.dataset.p) === Number(quickPallets);
                btn.className = "pal-pill font-mono text-xs font-extrabold py-1.5 rounded-xl border whitespace-nowrap " +
                    (active ? "bg-emerald-400 border-emerald-200 text-slate-950" : "bg-slate-900/65 border-slate-400/35 text-slate-100");
            });
            setVal("q-custom-pallets", quickPallets);
            setText("q-rit-equiv", (quickPallets / PALLETS_PER_RIT).toFixed(2) + " Rit");

            if (ROOM_IDS.indexOf(quickRoom) !== -1) {
                var avail = sumStats[quickRoom].closeP;
                if (quickPallets > avail) {
                    setText("quick-stock-warning", "Peringatan Stok: Kamar " + quickRoom + " hanya tersisa " + avail + " P (muatan " + quickPallets + " P).");
                    showEl("quick-stock-warning", true);
                } else {
                    showEl("quick-stock-warning", false);
                }
            } else {
                showEl("quick-stock-warning", false);
            }
        }
    }

    function renderDispatchLists() {
        var dObj = getDay(state.date);
        var lbl = getOtherLabel();

        document.querySelectorAll("#dispatch-status-filter-bar .df-btn").forEach(function (btn) {
            var active = btn.dataset.dfilter === dispatchSectionFilter;
            btn.className = "df-btn py-1.5 px-1 rounded-xl text-[10.5px] whitespace-nowrap " +
                (active ? "font-extrabold bg-white text-slate-900 shadow-xs" : "font-bold text-slate-600");
        });

        showEl("sec-pending-wrap", dispatchSectionFilter === "all" || dispatchSectionFilter === "pending" || dispatchSectionFilter === "delayed");
        showEl("sec-completed-wrap", dispatchSectionFilter === "all" || dispatchSectionFilter === "completed");
        showEl("sec-cancelled-wrap", dispatchSectionFilter === "all" || dispatchSectionFilter === "delayed");

        var filteredPending = getFilteredAndSortedPending(dObj);
        updateSearchSortToolbarUI(dObj.pending.length, filteredPending.length);

        if (dObj.pending.length === 0) {
            setHTML("pending-list", '<div class="lg-card rounded-[22px] p-4 text-center text-xs text-slate-600">Belum ada antrean truk pada ' + esc(state.date) + '.</div>');
        } else if (filteredPending.length === 0) {
            setHTML("pending-list", '<div class="lg-card rounded-[22px] p-4 text-center text-xs text-slate-600 space-y-2">' +
                '<div>Tidak ada armada yang cocok dengan pencarian/filter saat ini.</div>' +
                '<button type="button" onclick="WMS.resetPendingFilterSort()" class="px-3 py-1.5 rounded-xl bg-sky-600 text-white text-[11px] font-bold whitespace-nowrap">Reset Pencarian &amp; Filter</button>' +
            '</div>');
        } else {
            setHTML("pending-list", filteredPending.map(function (it, idx) {
                var lateMin = getOverdueMinutes(it.schedTime);
                var isDelayed = Boolean(it.isDelayed || lateMin > 0);
                var isSplit = hasValidSplit(it);
                var isUnset = !isSplit && (!it.room || it.room === "unset");
                var telHref = buildTelHref(it.phone);
                var borderCls = isDelayed ? "border-l-red-500 bg-red-50/40" : (isSplit ? "border-l-amber-500" : (isUnset ? "border-l-amber-500" : "border-l-sky-500"));
                var totP = getTotalItemPallets(it);

                var callAction = telHref
                    ? '<a href="' + telHref + '" class="btn-fit inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11.5px] font-bold shadow-xs" style="padding:10px 8px;">' + SVG_PHONE + ' <span class="truncate">Hubungi Supir</span></a>'
                    : '<button type="button" onclick="WMS.openEditModal(\'pending\',\'' + esc(it.id) + '\')" class="btn-fit inline-flex items-center justify-center gap-1.5 rounded-2xl bg-white/80 text-slate-700 text-[11.5px] font-bold" style="padding:10px 8px;">' + SVG_PHONE + ' <span class="truncate">Isi No. Supir</span></button>';

                var roomControlsHtml = "";
                if (isSplit) {
                    var spA = it.roomSplits[0];
                    var spB = it.roomSplits[1];
                    roomControlsHtml =
                        '<div class="rounded-2xl bg-amber-50/85 border border-amber-300/80 p-2 mb-2 space-y-1.5">' +
                            '<div class="flex items-center justify-between text-[10.5px] font-extrabold text-amber-950">' +
                                '<span>Mode Pecah 2 Kamar (Darurat)</span>' +
                                '<button type="button" onclick="WMS.togglePendingItemSplit(\'' + esc(it.id) + '\')" class="px-2 py-0.5 rounded-lg bg-white border border-amber-300 text-slate-800 text-[10px] font-bold">Gabung 1 Kamar</button>' +
                            '</div>' +
                            '<div class="grid grid-cols-[1fr_68px] gap-1.5">' +
                                '<select onchange="WMS.setPendingSplitPart(\'' + esc(it.id) + '\',0,\'room\',this.value)" class="lg-input h-[40px] rounded-xl px-2 text-xs font-bold text-slate-800">' +
                                    buildRoomOptionsHtml(spA.room, lbl, false) +
                                '</select>' +
                                '<input type="number" min="1" max="50" value="' + (spA.pallets || 3) + '" onchange="WMS.setPendingSplitPart(\'' + esc(it.id) + '\',0,\'pallets\',this.value)" class="lg-input h-[40px] rounded-xl px-1.5 font-mono text-xs font-extrabold text-center">' +
                            '</div>' +
                            '<div class="grid grid-cols-[1fr_68px] gap-1.5">' +
                                '<select onchange="WMS.setPendingSplitPart(\'' + esc(it.id) + '\',1,\'room\',this.value)" class="lg-input h-[40px] rounded-xl px-2 text-xs font-bold text-slate-800">' +
                                    buildRoomOptionsHtml(spB.room, lbl, false) +
                                '</select>' +
                                '<input type="number" min="1" max="50" value="' + (spB.pallets || 3) + '" onchange="WMS.setPendingSplitPart(\'' + esc(it.id) + '\',1,\'pallets\',this.value)" class="lg-input h-[40px] rounded-xl px-1.5 font-mono text-xs font-extrabold text-center">' +
                            '</div>' +
                        '</div>';
                } else {
                    roomControlsHtml =
                        '<div class="grid grid-cols-[1fr_68px_auto] gap-1.5 mb-2">' +
                            '<select onchange="WMS.setPendingRoom(\'' + esc(it.id) + '\',this.value)" class="lg-input h-[40px] min-w-0 w-full rounded-2xl px-2.5 text-xs font-bold text-slate-800">' +
                                buildRoomOptionsHtml(it.room, lbl, true) +
                            '</select>' +
                            '<input type="number" min="1" max="50" value="' + (it.pallets || 18) + '" onchange="WMS.setPendingPallets(\'' + esc(it.id) + '\',this.value)" class="lg-input h-[40px] rounded-2xl px-1.5 font-mono text-xs font-extrabold text-center">' +
                            '<button type="button" onclick="WMS.togglePendingItemSplit(\'' + esc(it.id) + '\')" class="h-[40px] px-2.5 rounded-2xl bg-amber-500/20 border border-amber-300/70 text-amber-950 text-[10.5px] font-extrabold whitespace-nowrap">+ Pecah</button>' +
                        '</div>';
                }

                return '<div class="lg-card rounded-[22px] p-3 border-l-4 ' + borderCls + '">' +
                    '<div class="flex items-center justify-between gap-2 mb-1">' +
                        '<div class="flex items-center gap-1.5 flex-wrap min-w-0">' +
                            '<strong class="text-[13px] text-slate-900">#' + (idx + 1) + ' ' + esc(it.center) + '</strong>' +
                            '<span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/18 text-sky-800 whitespace-nowrap">' + esc(it.rit || "Rit 1") + '</span>' +
                            '<span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ' + (isDelayed ? "bg-red-500/18 text-red-800" : "bg-white/80 text-slate-700") + '">' + esc(it.schedTime) + (it.isDelayed ? " (+30m)" : "") + '</span>' +
                        '</div>' +
                        '<span class="font-mono text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 ' + (isSplit ? "bg-amber-500/25 text-amber-950" : (isUnset ? "bg-amber-500/20 text-amber-900" : "bg-sky-500/18 text-sky-800")) + '">' + esc(totP + " P · " + formatItemRoomSummary(it)) + '</span>' +
                    '</div>' +
                    '<div class="text-xs text-slate-700 mb-2">' +
                        '<span class="font-mono font-extrabold text-slate-900">' + esc(it.plate) + '</span> · <span class="font-semibold">' + esc(it.driver) + '</span>' +
                        (it.phone ? '<span class="font-mono text-slate-600"> · ' + esc(it.phone) + '</span>' : '<span class="text-amber-700 text-[11px]"> · (No. telepon belum diisi)</span>') +
                    '</div>' +
                    '<div class="grid grid-cols-2 gap-2 mb-2">' +
                        callAction +
                        '<button type="button" onclick="WMS.openSmsTemplateModal(\'pending\',\'' + esc(it.id) + '\')" class="btn-fit inline-flex items-center justify-center gap-1.5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-[11.5px] font-bold shadow-xs" style="padding:10px 8px;">' + SVG_MSG + ' <span class="truncate">Kirim Pesan</span></button>' +
                    '</div>' +
                    roomControlsHtml +
                    '<div class="flex flex-wrap gap-1.5">' +
                        '<button type="button" onclick="WMS.completePending(\'' + esc(it.id) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-slate-950 text-white text-[11px] font-bold whitespace-nowrap">' + SVG_CHECK + ' <span>Selesai Muat</span></button>' +
                        '<button type="button" onclick="WMS.openKakaoMapWithCopy(\'' + esc(it.center) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-amber-400/25 text-amber-950 text-[11px] font-extrabold whitespace-nowrap">' + SVG_NAV + ' <span>KakaoMap Rute</span></button>' +
                        '<button type="button" onclick="WMS.openEditModal(\'pending\',\'' + esc(it.id) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-sky-500/18 text-sky-900 text-[11px] font-bold whitespace-nowrap">' + SVG_EDIT + ' <span>Ganti Truk</span></button>' +
                        '<button type="button" onclick="WMS.delayPending30(\'' + esc(it.id) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2 rounded-xl bg-amber-500/18 text-amber-900 text-[11px] font-bold whitespace-nowrap">' + SVG_CLOCK + ' <span>+30m</span></button>' +
                        '<button type="button" onclick="WMS.cancelPending(\'' + esc(it.id) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2 rounded-xl bg-red-500/15 text-red-800 text-[11px] font-bold whitespace-nowrap">' + SVG_CANCEL + ' <span>Cancel</span></button>' +
                    '</div>' +
                '</div>';
            }).join(""));
        }

        if (dObj.completed.length === 0) {
            setHTML("completed-list", '<div class="lg-card rounded-[22px] p-4 text-center text-xs text-slate-600">Belum ada muatan selesai pada ' + esc(state.date) + '.</div>');
        } else {
            setHTML("completed-list", dObj.completed.map(function (c, idx) {
                var telHref = buildTelHref(c.phone);
                var totP = getTotalItemPallets(c);
                var rmBadgeTxt = totP + " P · " + formatItemRoomSummary(c);
                var lTypeBadge = (c.loadType && c.loadType !== "출고") ? ' <span class="ml-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/18 text-indigo-800 whitespace-nowrap">' + esc(c.loadType) + '</span>' : "";
                var issue = ((c.issueTag && c.issueTag !== "Normal") || c.issueRemark) ? ' <span class="ml-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500/18 text-red-800 whitespace-nowrap">' + esc(c.issueTag && c.issueTag !== "Normal" ? c.issueTag : "Kendala") + '</span>' : "";
                var callBtn = telHref
                    ? '<a href="' + telHref + '" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-emerald-500/18 text-emerald-900 text-[11px] font-bold whitespace-nowrap">' + SVG_PHONE + ' Call</a>'
                    : "";

                return '<div class="lg-card rounded-[22px] p-3 border-l-4 border-l-emerald-500">' +
                    '<div class="flex items-center justify-between gap-2 mb-1">' +
                        '<div class="flex items-center gap-1.5 flex-wrap">' +
                            '<strong class="text-[12.5px] text-slate-900">#' + (idx + 1) + ' ' + esc(c.center) + '</strong>' +
                            '<span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80 text-slate-700 whitespace-nowrap">' + esc(c.actualTime || c.schedTime) + '</span>' +
                        '</div>' +
                        '<span class="font-mono text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/18 text-emerald-900 whitespace-nowrap shrink-0">' + esc(rmBadgeTxt) + '</span>' +
                    '</div>' +
                    '<div class="text-xs text-slate-700 mb-2 leading-relaxed">' +
                        '<span class="font-mono font-extrabold text-slate-900">' + esc(c.plate) + '</span> · ' + esc(c.driver) +
                        ' <span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80 text-slate-700 whitespace-nowrap">' + esc(c.sku || "쿠팡 350") + ' · ' + esc(formatGradeLabel(c.grade)) + '</span>' + lTypeBadge + issue +
                    '</div>' +
                    '<div class="flex flex-wrap gap-1.5">' +
                        callBtn +
                        '<button type="button" onclick="WMS.openSmsTemplateModal(\'completed\',\'' + esc(c.id) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-sky-500/18 text-sky-900 text-[11px] font-bold whitespace-nowrap">' + SVG_MSG + ' Pesan</button>' +
                        '<button type="button" onclick="WMS.openKakaoMapWithCopy(\'' + esc(c.center) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-amber-400/25 text-amber-950 text-[11px] font-bold whitespace-nowrap">' + SVG_NAV + ' KakaoMap</button>' +
                        '<button type="button" onclick="WMS.openEditModal(\'completed\',\'' + esc(c.id) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-white/80 text-slate-700 text-[11px] font-bold whitespace-nowrap">' + SVG_EDIT + ' Edit</button>' +
                        '<button type="button" onclick="WMS.undoCompleted(\'' + esc(c.id) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-amber-500/18 text-amber-900 text-[11px] font-bold whitespace-nowrap">' + SVG_UNDO + ' Batal Muat</button>' +
                    '</div>' +
                '</div>';
            }).join(""));
        }

        if (dObj.cancelled.length === 0) {
            setHTML("cancelled-list", '<div class="lg-card rounded-[22px] p-3.5 text-center text-xs text-slate-600">Tidak ada jadwal dibatalkan.</div>');
        } else {
            setHTML("cancelled-list", dObj.cancelled.map(function (x) {
                return '<div class="lg-card rounded-[22px] p-3 border-l-4 border-l-red-500 flex items-center justify-between gap-2">' +
                    '<span class="text-xs text-slate-700"><strong class="font-mono">' + esc(x.plate) + '</strong> → ' + esc(x.center) + '</span>' +
                    '<button type="button" onclick="WMS.restoreCancelled(\'' + esc(x.id) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-emerald-500/18 text-emerald-900 text-[11px] font-bold whitespace-nowrap">' + SVG_UNDO + ' Pulihkan</button>' +
                '</div>';
            }).join(""));
        }
    }

    function buildRoomOptionsHtml(selectedVal, otherLbl, includeUnset) {
        var opts = [];
        if (includeUnset) {
            opts.push('<option value="unset"' + (selectedVal === "unset" ? " selected" : "") + '>Pilih Kamar...</option>');
        }
        ROOM_IDS.forEach(function (r) {
            opts.push('<option value="' + r + '"' + (selectedVal === r ? " selected" : "") + '>Kamar ' + r + '</option>');
        });
        opts.push('<option value="other"' + (selectedVal === "other" ? " selected" : "") + '>' + esc(otherLbl) + '</option>');
        return opts.join("");
    }

    function renderShiftSheetTable() {
        var dObj = getDay(state.date);
        var sh = dObj.shiftSheet || createDefaultShiftSheet();
        var grandTotal = 0;

        setHTML("shift-sheet-tbody", SHIFT_SHEET_ROWS.map(function (rw) {
            var cell = sh[rw.key] || { blue: "", white: "" };
            var bVal = cell.blue !== "" && cell.blue !== null ? Number(cell.blue) : 0;
            var wVal = cell.white !== "" && cell.white !== null ? Number(cell.white) : 0;
            var rowTot = bVal + wVal;
            grandTotal += rowTot;

            var rowBg = rw.highlight ? "bg-rose-50/85" : "bg-white/75";
            var labelColor = rw.highlight ? "text-rose-700" : "text-slate-900";

            return '<tr class="border-b border-slate-300/80 ' + rowBg + '">' +
                '<td class="pl-2.5 pr-1 border-r border-slate-300/80">' +
                    '<div class="text-[11.5px] font-black leading-tight ' + labelColor + '">' + esc(rw.kr) + '</div>' +
                    '<div class="text-[10.5px] font-semibold text-slate-600 leading-tight mt-0.5">' + esc(rw.idLabel) + '</div>' +
                '</td>' +
                '<td class="border-r border-slate-300/80 bg-blue-50/40">' +
                    '<div class="flex items-center justify-center gap-1">' +
                        '<input type="number" min="0" value="' + esc(cell.blue) + '" placeholder="0" oninput="WMS.updateShiftSheetCell(\'' + rw.key + '\',\'blue\',this.value)" class="rounded-xl border border-blue-200 bg-white py-1 px-1 font-mono text-xs font-extrabold text-center text-blue-800">' +
                        '<span class="text-[11px] font-extrabold text-slate-600">P</span>' +
                    '</div>' +
                '</td>' +
                '<td class="border-r border-slate-300/80">' +
                    '<div class="flex items-center justify-center gap-1">' +
                        '<input type="number" min="0" value="' + esc(cell.white) + '" placeholder="0" oninput="WMS.updateShiftSheetCell(\'' + rw.key + '\',\'white\',this.value)" class="rounded-xl border border-slate-300 bg-white py-1 px-1 font-mono text-xs font-extrabold text-center text-slate-900">' +
                        '<span class="text-[11px] font-extrabold text-slate-600">P</span>' +
                    '</div>' +
                '</td>' +
                '<td class="text-center font-mono text-xs font-extrabold text-slate-900 bg-slate-100/75 whitespace-nowrap" id="sh-tot-' + rw.key + '">' + rowTot + ' P</td>' +
            '</tr>';
        }).join(""));

        setText("shift-sheet-badge", "Total: " + grandTotal + " P");
    }

    function refreshInboundPreview() {
        var sum = calcSummary(getDay(state.date));
        var addTotal = 0;
        ROOM_IDS.forEach(function (r) {
            var inp = el("in-val-" + r);
            var val = Math.max(0, Number(inp ? inp.value : 0) || 0);
            addTotal += val;
            var cell = el("in-cell-" + r);
            if (cell) {
                cell.className = "rounded-2xl p-2.5 border transition " + (val > 0 ? "bg-sky-50/85 border-sky-400" : "bg-white/70 border-white/90");
            }
        });
        setText("in-sum-preview", addTotal + " P");
        setText("in-total-preview", (sum.totalClosing + addTotal) + " P");
        var btnSave = el("btn-save-inbound");
        if (btnSave) {
            var spanTxt = btnSave.querySelector("span");
            if (spanTxt) spanTxt.textContent = addTotal > 0 ? "Simpan 입고 (" + addTotal + " P)" : "Simpan 입고";
        }
    }

    function renderMatrixTab() {
        renderShiftSheetTable();

        var dObj = getDay(state.date);
        var sum = calcSummary(dObj);

        var btnToggle = el("btn-toggle-stok-langsung");
        if (btnToggle) {
            btnToggle.textContent = "+Stok Langsung: " + (state.stokLangsungMode ? "ON" : "OFF");
            btnToggle.className = "font-mono text-[10px] font-bold px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 " +
                (state.stokLangsungMode ? "bg-sky-500/18 text-sky-900 border-white/80" : "bg-amber-500/20 text-amber-900 border-white/80");
        }
        setText(
            "inbound-mode-desc",
            state.stokLangsungMode
                ? "Mode +Stok Langsung aktif: angka yang diisi ditambahkan ke kolom MASUK (입고) kamar."
                : "Mode Set Ulang MASUK: angka yang diisi menggantikan nilai MASUK (입고) kamar."
        );

        var prevVals = {};
        ROOM_IDS.forEach(function (r) {
            var existing = el("in-val-" + r);
            prevVals[r] = existing ? existing.value : "";
        });

        setHTML("inbound-rooms-grid", ROOM_IDS.map(function (r) {
            var closeVal = sum.roomStats[r].closeP;
            var focusBadge = closeVal < 0
                ? "bg-red-500/20 text-red-800"
                : ((r === "3" || r === "4") ? "bg-sky-500/18 text-sky-800" : "bg-slate-200/80 text-slate-700");
            return '<div id="in-cell-' + r + '" class="rounded-2xl p-2.5 border transition bg-white/70 border-white/90">' +
                '<div class="flex items-center justify-between mb-1.5">' +
                    '<strong class="text-xs text-slate-900">Kamar ' + r + '</strong>' +
                    '<span class="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ' + focusBadge + '">' + closeVal + ' P</span>' +
                '</div>' +
                '<input type="number" min="0" id="in-val-' + r + '" value="' + esc(prevVals[r]) + '" placeholder="0" oninput="WMS.refreshInboundPreview()" class="w-full rounded-xl border border-slate-300 bg-white py-1.5 px-2 font-mono text-base font-extrabold text-center text-slate-900">' +
                '<div class="grid grid-cols-3 gap-1 mt-1.5">' +
                    '<button type="button" onclick="WMS.addInboundQuick(\'' + r + '\',6)" class="h-[40px] rounded-xl bg-slate-200/80 text-slate-800 font-mono text-[10.5px] font-extrabold whitespace-nowrap">+6</button>' +
                    '<button type="button" onclick="WMS.addInboundQuick(\'' + r + '\',18)" class="h-[40px] rounded-xl bg-slate-200/80 text-slate-800 font-mono text-[10.5px] font-extrabold whitespace-nowrap">+18</button>' +
                    '<button type="button" onclick="WMS.setInboundZero(\'' + r + '\')" class="h-[40px] rounded-xl bg-slate-200/80 text-slate-600 font-mono text-[10.5px] font-extrabold whitespace-nowrap">0</button>' +
                '</div>' +
            '</div>';
        }).join(""));
        refreshInboundPreview();

        var activeRoomEl = document.activeElement;
        var activeRoomKey = activeRoomEl && activeRoomEl.dataset ? activeRoomEl.dataset.roomKey : "";
        var activeRoomField = activeRoomEl && activeRoomEl.dataset ? activeRoomEl.dataset.roomField : "";

        var matrixRowsHtml = ROOM_IDS.map(function (r) {
            var st = sum.roomStats[r];
            var korCls = st.adjP < 0 ? "text-red-600" : (st.adjP > 0 ? "text-emerald-600" : "text-indigo-600");
            var sisaCls = st.closeP < 0 ? "text-red-600" : "text-slate-900";
            return '<tr class="border-t border-slate-200/70 ' + (st.closeP < 0 ? "bg-red-50/70" : ((r === "3" || r === "4") ? "bg-sky-50/55" : "")) + '">' +
                '<td class="text-center font-extrabold text-slate-900">K' + r + '</td>' +
                '<td class="text-center"><input type="number" min="0" id="mat-open-' + r + '" data-room-key="' + r + '" data-room-field="opening" value="' + st.openP + '" oninput="WMS.editRoomField(\'' + r + '\',\'opening\',this.value)" class="rounded-xl border border-sky-300 bg-white text-center font-mono font-bold text-slate-900"></td>' +
                '<td class="text-center"><input type="number" min="0" id="mat-in-' + r + '" data-room-key="' + r + '" data-room-field="inbound" value="' + st.inP + '" oninput="WMS.editRoomField(\'' + r + '\',\'inbound\',this.value)" class="rounded-xl border border-sky-300 bg-[#f0f9ff] text-center font-mono font-extrabold text-[#0284c7]"></td>' +
                '<td class="text-center font-mono font-extrabold text-amber-600">' + st.outP + '</td>' +
                '<td class="text-center font-mono font-extrabold ' + korCls + '">' + st.adjP + '</td>' +
                '<td class="text-center font-mono font-black ' + sisaCls + '">' + st.closeP + ' P</td>' +
            '</tr>';
        }).join("");

        var totKorCls = sum.totalAdjSum < 0 ? "text-red-700" : (sum.totalAdjSum > 0 ? "text-emerald-700" : "text-indigo-700");
        var totSisaCls = sum.totalClosing < 0 ? "text-red-700" : "text-slate-950";
        matrixRowsHtml += '<tr class="border-t-2 border-slate-300 bg-slate-100/95 text-slate-900 font-extrabold">' +
            '<td class="text-center text-[10.5px] tracking-tight">TOTAL</td>' +
            '<td class="text-center font-mono">' + sum.totalOpening + '</td>' +
            '<td class="text-center font-mono text-sky-700">' + sum.roomInboundSum + '</td>' +
            '<td class="text-center font-mono text-amber-700">' + sum.totalP3Out + '</td>' +
            '<td class="text-center font-mono ' + totKorCls + '">' + sum.totalAdjSum + '</td>' +
            '<td class="text-center font-mono font-black ' + totSisaCls + '">' + sum.totalClosing + ' P</td>' +
        '</tr>';

        setHTML("matrix-tbody", matrixRowsHtml);

        if (activeRoomKey && activeRoomField) {
            var restoreInp = document.querySelector('[data-room-key="' + activeRoomKey + '"][data-room-field="' + activeRoomField + '"]');
            if (restoreInp && document.activeElement !== restoreInp) restoreInp.focus();
        }

        setHTML("opname-tbody", ROOM_IDS.map(function (r) {
            var sysP = sum.roomStats[r].closeP;
            return '<tr class="border-t border-slate-200/70">' +
                '<td class="p-2 font-extrabold">K' + r + '</td>' +
                '<td class="p-2 text-center font-mono font-bold">' + sysP + ' P</td>' +
                '<td class="p-2 text-center"><input type="number" min="0" id="op-phys-' + r + '" value="' + sysP + '" oninput="WMS.previewOpnameRow(\'' + r + '\')" class="w-16 rounded-xl border border-slate-300 bg-white py-1 text-center font-mono font-bold"></td>' +
                '<td class="p-2 text-center font-mono font-extrabold text-emerald-600" id="op-diff-' + r + '">0 P</td>' +
                '<td class="p-2 text-right"><button type="button" onclick="WMS.applySingleOpname(\'' + r + '\')" class="px-2.5 py-1 rounded-xl bg-emerald-500/18 text-emerald-900 font-bold text-[11px] whitespace-nowrap">OK</button></td>' +
            '</tr>';
        }).join(""));

        if (!dObj.stockLogs || dObj.stockLogs.length === 0) {
            setHTML("stock-log-list", "Belum ada mutasi manual hari ini.");
        } else {
            setHTML("stock-log-list", '<div class="divide-y divide-slate-200/70">' + dObj.stockLogs.map(function (lg) {
                return '<div class="py-2 flex items-center justify-between gap-2 text-xs">' +
                    '<span><strong class="font-mono">[' + esc(lg.time) + ']</strong> ' + esc(lg.label) + '</span>' +
                    '<button type="button" onclick="WMS.deleteStockLog(\'' + esc(lg.id) + '\')" class="px-2 py-0.5 rounded-xl bg-red-500/15 text-red-800 font-bold text-[11px] whitespace-nowrap">Hapus</button>' +
                '</div>';
            }).join("") + '</div>');
        }
    }

    /* Peta rute interaktif v4.6.
       Teknologi: SVG vektor offline dengan proyeksi lon/lat sederhana
       (equirectangular) untuk wilayah ibu kota-Chungcheong. Tanpa tile
       luar, jadi tetap jalan di APK/offline dan tidak gagal karena
       jaringan. Koordinat simpul adalah titik wilayah/center perkiraan
       (bukan alamat gerbang gudang persis); KakaoMap tetap rujukan
       rute jalan sebenarnya. Penanda truk adalah estimasi dari jadwal
       상차 di aplikasi, bukan GPS truk. */
    var ROUTE_MAP_ORIGIN = { name: "음성3공장", lat: 36.9685, lon: 127.5417 };
    var ROUTE_MAP_BOUNDS = { lonMin: 126.32, lonMax: 127.78, latMin: 36.12, latMax: 37.78 };
    var routeMapView = { scale: 1, tx: 0, ty: 0 };
    var routeMapSelectedCenter = "";
    var routeMapLastRows = [];
    var routeMapSuppressClickUntil = 0;
    var routeMapGesturesBound = false;

    function routeMapProject(lat, lon) {
        var b = ROUTE_MAP_BOUNDS;
        return {
            x: 24 + ((lon - b.lonMin) / (b.lonMax - b.lonMin)) * 412,
            y: 18 + ((b.latMax - lat) / (b.latMax - b.latMin)) * 304
        };
    }

    function getWarehouseGeoCoord(name, fallbackIndex) {
        var n = String(name || "");
        var known = [
            [/인천\s*15|인천15/, 37.545, 126.675, "Incheon Seo-gu"],
            [/인천\s*11|인천11/, 37.448, 126.655, "Incheon"],
            [/시흥/, 37.380, 126.803, "Siheung"],
            [/부천/, 37.503, 126.766, "Bucheon"],
            [/김포/, 37.615, 126.716, "Gimpo"],
            [/인천/, 37.456, 126.705, "Incheon"],
            [/성남/, 37.420, 127.126, "Seongnam"],
            [/송파/, 37.514, 127.106, "Songpa, Seoul"],
            [/하남/, 37.539, 127.215, "Hanam"],
            [/서울/, 37.567, 126.978, "Seoul"],
            [/곤지암|광주/, 37.360, 127.318, "Gonjiam, Gwangju"],
            [/양지/, 37.201, 127.281, "Yangji, Yongin"],
            [/용인/, 37.241, 127.178, "Yongin"],
            [/수원/, 37.264, 127.029, "Suwon"],
            [/화성/, 37.199, 126.832, "Hwaseong"],
            [/오산/, 37.150, 127.077, "Osan"],
            [/평택/, 36.992, 127.053, "Pyeongtaek"],
            [/안성/, 37.008, 127.280, "Anseong"],
            [/천안/, 36.815, 127.114, "Cheonan"],
            [/아산/, 36.790, 126.988, "Asan"],
            [/세종/, 36.480, 127.289, "Sejong"],
            [/대전/, 36.350, 127.385, "Daejeon"],
            [/청주/, 36.642, 127.489, "Cheongju"],
            [/충주/, 36.991, 127.926, "Chungju"],
            [/음성/, 36.940, 127.690, "Eumseong"],
            [/진천/, 36.855, 127.435, "Jincheon"],
            [/이천/, 37.272, 127.435, "Icheon"],
            [/여주/, 37.298, 127.637, "Yeoju"],
            [/안양/, 37.394, 126.957, "Anyang"],
            [/군포|의왕/, 37.356, 126.936, "Gunpo/Uiwang"],
            [/안산/, 37.322, 126.821, "Ansan"]
        ];
        for (var i = 0; i < known.length; i++) {
            if (known[i][0].test(n)) {
                var p = routeMapProject(known[i][1], known[i][2]);
                return { x: p.x, y: p.y, lat: known[i][1], lon: known[i][2], area: known[i][3], exactArea: true };
            }
        }
        /* Tujuan tak dikenal: titik deterministik di koridor tengah agar
           tetap bisa diketuk; detailnya jujur menyebut perkiraan wilayah
           dan mengarahkan ke pencarian KakaoMap untuk alamat persis. */
        var hash = 0;
        for (var j = 0; j < n.length; j++) hash = ((hash * 31) + n.charCodeAt(j)) >>> 0;
        var lat = 36.55 + ((hash % 100) / 100) * 0.95;
        var lon = 126.75 + (((hash >> 7) % 100) / 100) * 0.75;
        var fp = routeMapProject(lat, lon);
        return { x: fp.x, y: fp.y, lat: lat, lon: lon, area: "Wilayah perkiraan", exactArea: false };
    }

    function formatMapNodeLabel(name) {
        var s = String(name || "").trim();
        return s.length <= 11 ? s : s.slice(0, 10) + "…";
    }

    function isCoupangCenter(name) {
        return /쿠팡|인천|양지|시흥|평택|곤지암|용인|성남/.test(String(name || ""));
    }

    function routeMapNextItem(row) {
        if (!row || !row.pendingItems || !row.pendingItems.length) return null;
        return row.pendingItems.slice().sort(function (a, b) {
            var am = parseClockMinutes(a.schedTime), bm = parseClockMinutes(b.schedTime);
            if (am === null && bm === null) return 0;
            if (am === null) return 1;
            if (bm === null) return -1;
            return am - bm;
        })[0];
    }

    function routeMapOverallNext(rows) {
        var best = null;
        rows.forEach(function (rw) {
            var item = routeMapNextItem(rw);
            if (!item) return;
            var mins = parseClockMinutes(item.schedTime);
            var rank = mins === null ? 99999 : mins;
            if (!best || rank < best.rank) best = { row: rw, item: item, rank: rank };
        });
        return best;
    }

    function applyRouteMapTransform() {
        var world = el("route-map-world");
        if (world) {
            world.setAttribute("transform",
                "translate(" + routeMapView.tx.toFixed(1) + " " + routeMapView.ty.toFixed(1) + ") scale(" + routeMapView.scale.toFixed(3) + ")");
        }
        setText("route-map-zoom-label", Math.round(routeMapView.scale * 100) + "%");
        var wrap = el("route-map-wrap"), bar = el("route-map-scale-bar");
        if (wrap && bar) {
            /* 10 km pada lintang 37 derajat kira-kira 0,112 derajat bujur,
               setara 31,6 satuan viewBox sebelum zoom. */
            var pxPerUnit = (wrap.clientWidth || 460) / 460;
            bar.style.width = Math.max(14, 31.6 * routeMapView.scale * pxPerUnit) + "px";
        }
    }

    function clampRouteMapView() {
        routeMapView.scale = Math.max(1, Math.min(4, routeMapView.scale));
        var maxTx = 40, minTx = 460 - 460 * routeMapView.scale - 40;
        var maxTy = 30, minTy = 340 - 340 * routeMapView.scale - 30;
        routeMapView.tx = Math.max(minTx, Math.min(maxTx, routeMapView.tx));
        routeMapView.ty = Math.max(minTy, Math.min(maxTy, routeMapView.ty));
        if (routeMapView.scale === 1) { routeMapView.tx = 0; routeMapView.ty = 0; }
    }

    function zoomRouteMapAt(factor, centerX, centerY) {
        var wrap = el("route-map-wrap");
        var rect = wrap ? wrap.getBoundingClientRect() : { width: 460, height: 340, left: 0, top: 0 };
        var cx = centerX == null ? 230 : ((centerX - rect.left) / Math.max(1, rect.width)) * 460;
        var cy = centerY == null ? 170 : ((centerY - rect.top) / Math.max(1, rect.height)) * 340;
        var oldScale = routeMapView.scale;
        var nextScale = Math.max(1, Math.min(4, oldScale * factor));
        if (nextScale === oldScale) return;
        var worldX = (cx - routeMapView.tx) / oldScale;
        var worldY = (cy - routeMapView.ty) / oldScale;
        routeMapView.scale = nextScale;
        routeMapView.tx = cx - worldX * nextScale;
        routeMapView.ty = cy - worldY * nextScale;
        clampRouteMapView();
        applyRouteMapTransform();
    }

    function initRouteMapGestures() {
        if (routeMapGesturesBound) return;
        var wrap = el("route-map-wrap");
        if (!wrap) return;
        routeMapGesturesBound = true;
        var pointers = {};
        var start = null;
        var pinch = null;

        function pointerList() {
            return Object.keys(pointers).map(function (k) { return pointers[k]; });
        }
        wrap.addEventListener("pointerdown", function (ev) {
            if (ev.target.closest && ev.target.closest(".route-map-controls")) return;
            pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY, type: ev.pointerType };
            try { wrap.setPointerCapture(ev.pointerId); } catch (e) {}
            var list = pointerList();
            if (list.length === 2) {
                pinch = {
                    dist: Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y),
                    midX: (list[0].x + list[1].x) / 2,
                    midY: (list[0].y + list[1].y) / 2,
                    scale: routeMapView.scale, tx: routeMapView.tx, ty: routeMapView.ty
                };
                start = null;
            } else if (list.length === 1) {
                start = { x: ev.clientX, y: ev.clientY, lastX: ev.clientX, lastY: ev.clientY,
                          tx: routeMapView.tx, ty: routeMapView.ty, mode: ev.pointerType === "mouse" ? "pan" : "undecided", moved: 0 };
            }
        });
        wrap.addEventListener("pointermove", function (ev) {
            if (!pointers[ev.pointerId]) return;
            pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY, type: ev.pointerType };
            var list = pointerList();
            var rect = wrap.getBoundingClientRect();
            var unitX = 460 / Math.max(1, rect.width);
            var unitY = 340 / Math.max(1, rect.height);
            if (list.length >= 2 && pinch) {
                var dist = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
                var midX = (list[0].x + list[1].x) / 2, midY = (list[0].y + list[1].y) / 2;
                var factor = pinch.dist > 0 ? dist / pinch.dist : 1;
                var nextScale = Math.max(1, Math.min(4, pinch.scale * factor));
                var startCx = ((pinch.midX - rect.left) / Math.max(1, rect.width)) * 460;
                var startCy = ((pinch.midY - rect.top) / Math.max(1, rect.height)) * 340;
                var worldX = (startCx - pinch.tx) / pinch.scale;
                var worldY = (startCy - pinch.ty) / pinch.scale;
                var cx = ((midX - rect.left) / Math.max(1, rect.width)) * 460;
                var cy = ((midY - rect.top) / Math.max(1, rect.height)) * 340;
                routeMapView.scale = nextScale;
                routeMapView.tx = cx - worldX * nextScale;
                routeMapView.ty = cy - worldY * nextScale;
                clampRouteMapView();
                applyRouteMapTransform();
                routeMapSuppressClickUntil = Date.now() + 350;
                ev.preventDefault();
                return;
            }
            if (!start) return;
            var dx = ev.clientX - start.x, dy = ev.clientY - start.y;
            start.moved = Math.max(start.moved, Math.hypot(dx, dy));
            if (start.mode === "undecided" && start.moved > 8) {
                /* Geser tegak satu jari menggulir halaman; geser mendatar
                   menggeser peta. Jadi peta tidak mengunci scroll. */
                start.mode = Math.abs(dy) > Math.abs(dx) * 1.15 ? "page-scroll" : "pan";
            }
            if (start.mode === "page-scroll") {
                window.scrollBy(0, -(ev.clientY - start.lastY));
                routeMapSuppressClickUntil = Date.now() + 250;
            } else if (start.mode === "pan") {
                routeMapView.tx = start.tx + dx * unitX;
                routeMapView.ty = start.ty + dy * unitY;
                clampRouteMapView();
                applyRouteMapTransform();
                if (start.moved > 6) routeMapSuppressClickUntil = Date.now() + 250;
                ev.preventDefault();
            }
            start.lastX = ev.clientX;
            start.lastY = ev.clientY;
        });
        function endPointer(ev) {
            delete pointers[ev.pointerId];
            if (pointerList().length < 2) pinch = null;
            if (pointerList().length === 0) start = null;
        }
        wrap.addEventListener("pointerup", endPointer);
        wrap.addEventListener("pointercancel", endPointer);
        wrap.addEventListener("wheel", function (ev) {
            if (!ev.ctrlKey && !ev.metaKey) return; /* roda biasa tetap scroll halaman */
            ev.preventDefault();
            zoomRouteMapAt(ev.deltaY < 0 ? 1.15 : 0.87, ev.clientX, ev.clientY);
        }, { passive: false });
        wrap.addEventListener("dblclick", function (ev) {
            if (ev.target.closest && ev.target.closest(".route-map-controls")) return;
            zoomRouteMapAt(1.45, ev.clientX, ev.clientY);
        });
    }

    function renderRouteMapDetail(row, isNextOverall) {
        var box = el("map-node-detail");
        if (!box) return;
        if (!row) {
            box.innerHTML = '<div class="text-[12px] font-bold text-slate-200">Belum ada tujuan pada filter ini.</div>' +
                '<div class="text-[11px] text-slate-400 mt-1">Ganti filter atau tambah rit di Dispatch.</div>';
            return;
        }
        var tot = row.done + row.pend;
        var next = routeMapNextItem(row);
        var status = row.pend > 0
            ? (row.done > 0 ? "Sebagian selesai, masih antrean" : "Masih antrean")
            : "Selesai kirim";
        var eta = next ? widgetEtaLabel(next, new Date()) : "Tidak ada truk menunggu";
        var coord = getWarehouseGeoCoord(row.center, 0);
        box.innerHTML =
            '<div class="flex items-start justify-between gap-2">' +
                '<div class="min-w-0"><div class="text-[10px] font-extrabold tracking-wide text-sky-300">' +
                    (isNextOverall ? "TRUK BERIKUTNYA · " : "") + esc(coord.area.toUpperCase()) + '</div>' +
                '<div class="text-[16px] font-extrabold text-white break-words">' + esc(row.center) + '</div></div>' +
                '<span class="font-mono text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ' +
                    (row.pend > 0 ? "bg-amber-400/20 text-amber-200" : "bg-emerald-400/20 text-emerald-200") + '">' + esc(status) + '</span>' +
            '</div>' +
            '<div class="grid grid-cols-3 gap-2 mt-3 text-center">' +
                '<div class="rounded-xl bg-white/8 border border-white/10 p-2"><div class="font-mono text-[15px] font-black text-white">' + tot + ' Rit</div><div class="text-[10px] text-slate-400">Total</div></div>' +
                '<div class="rounded-xl bg-white/8 border border-white/10 p-2"><div class="font-mono text-[15px] font-black text-white">' + row.totalP + ' P</div><div class="text-[10px] text-slate-400">Palet</div></div>' +
                '<div class="rounded-xl bg-white/8 border border-white/10 p-2"><div class="font-mono text-[15px] font-black text-white">' + row.pend + ' / ' + row.done + '</div><div class="text-[10px] text-slate-400">Antre / Selesai</div></div>' +
            '</div>' +
            '<div class="mt-3 text-[12px] leading-relaxed text-slate-200"><span class="font-bold text-sky-200">' + esc(eta) + '</span>' +
                (next ? ' · ' + esc(next.plate || "plat belum ada") + (next.driver ? ' · ' + esc(next.driver) : '') + ' · ' + getTotalItemPallets(next) + ' P' : '') +
            '</div>' +
            '<div class="text-[10.5px] text-slate-400 mt-1">Estimasi dari jadwal 상차 di aplikasi, bukan GPS truk. Titik peta ' +
                (coord.exactArea ? "wilayah center perkiraan" : "perkiraan untuk tujuan tak dikenal") +
                ' (' + coord.lat.toFixed(3) + ', ' + coord.lon.toFixed(3) + '); rute jalan persis di KakaoMap.</div>' +
            '<div class="route-map-detail-actions">' +
                '<button type="button" data-map-action="filter" class="bg-sky-400 text-slate-950">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 5h16l-6 7v5l-4 2v-7z"/></svg>Filter di Dispatch</button>' +
                '<button type="button" data-map-action="kakao" class="bg-amber-400/25 text-amber-100">' + SVG_NAV + 'KakaoMap</button>' +
            '</div>';
        box.querySelectorAll("[data-map-action]").forEach(function (btn) {
            btn.addEventListener("click", function () {
                if (btn.dataset.mapAction === "filter") window.WMS.filterDispatchByCenter(row.center);
                else window.WMS.openKakaoMapWithCopy(row.center);
            });
        });
    }

    function selectRouteMapCenter(centerName) {
        if (Date.now() < routeMapSuppressClickUntil) return;
        routeMapSelectedCenter = centerName || "";
        renderCoupangRouteMap(routeMapLastRows);
    }

    function renderCoupangRouteMap(rows) {
        routeMapLastRows = rows || [];
        document.querySelectorAll("#map-filter-bar .map-fbtn").forEach(function (btn) {
            var active = btn.dataset.mfilter === mapRouteFilter;
            btn.className = "map-fbtn " + (active ? "bg-sky-400 text-slate-950 shadow-xs" : "text-slate-200");
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        });

        var filteredRows = routeMapLastRows.filter(function (rw) {
            if (mapRouteFilter === "coupang") return isCoupangCenter(rw.center);
            if (mapRouteFilter === "pending") return rw.pend > 0;
            return true;
        });
        setText("map-route-badge", filteredRows.length + " Rute Aktif");

        var overallNext = routeMapOverallNext(filteredRows);
        if (!filteredRows.some(function (rw) { return rw.center === routeMapSelectedCenter; })) {
            routeMapSelectedCenter = overallNext ? overallNext.row.center
                : (filteredRows[0] ? filteredRows[0].center : "");
        }

        var origin = routeMapProject(ROUTE_MAP_ORIGIN.lat, ROUTE_MAP_ORIGIN.lon);
        var nodes = filteredRows.map(function (rw, idx) {
            var geo = getWarehouseGeoCoord(rw.center, idx);
            return { row: rw, x: geo.x, y: geo.y, geo: geo };
        });

        /* Label anti-tumpuk: coba delapan arah, pilih yang paling sedikit
           menabrak label lain, titik simpul, dan tepi peta. */
        var placedLabels = [{ x: origin.x - 52, y: origin.y + 12, w: 104, h: 22 }];
        var labelOrder = nodes.slice().sort(function (a, b) {
            function rank(nd) {
                if (nd.row.center === routeMapSelectedCenter) return 0;
                if (nd.row.pend > 0) return 1;
                return 2;
            }
            return rank(a) - rank(b);
        });
        labelOrder.forEach(function (nd) {
            var text = formatMapNodeLabel(nd.row.center) + " · " + (nd.row.done + nd.row.pend) + "R";
            var w = Math.max(66, Math.min(118, text.length * 7.1 + 18));
            var h = 21;
            var candidates = [
                { x: nd.x - w / 2, y: nd.y - h - 10 }, { x: nd.x - w / 2, y: nd.y + 10 },
                { x: nd.x + 10, y: nd.y - h / 2 }, { x: nd.x - w - 10, y: nd.y - h / 2 },
                { x: nd.x + 8, y: nd.y - h - 8 }, { x: nd.x - w - 8, y: nd.y - h - 8 },
                { x: nd.x + 8, y: nd.y + 8 }, { x: nd.x - w - 8, y: nd.y + 8 },
                { x: nd.x - w / 2, y: nd.y - h - 34 }, { x: nd.x - w / 2, y: nd.y + 34 },
                { x: nd.x + 18, y: nd.y - h - 18 }, { x: nd.x - w - 18, y: nd.y + 18 }
            ];
            var best = null;
            candidates.forEach(function (c, ci) {
                var box = {
                    x: Math.max(4, Math.min(456 - w, c.x)),
                    y: Math.max(4, Math.min(336 - h, c.y)), w: w, h: h
                };
                var score = ci * 2;
                placedLabels.forEach(function (p) {
                    var overlapX = Math.max(0, Math.min(box.x + box.w, p.x + p.w) - Math.max(box.x, p.x));
                    var overlapY = Math.max(0, Math.min(box.y + box.h, p.y + p.h) - Math.max(box.y, p.y));
                    score += overlapX * overlapY * 6;
                });
                nodes.forEach(function (other) {
                    if (other === nd) return;
                    if (other.x > box.x - 5 && other.x < box.x + box.w + 5 &&
                        other.y > box.y - 5 && other.y < box.y + box.h + 5) score += 180;
                });
                if (!best || score < best.score) best = { box: box, score: score };
            });
            nd.label = best.box;
            nd.labelText = text;
            placedLabels.push(best.box);
        });

        function landPath() {
            var pts = [[126.38,37.72],[126.72,37.78],[127.02,37.68],[127.38,37.58],[127.68,37.38],
                       [127.76,36.95],[127.62,36.48],[127.40,36.16],[126.92,36.18],[126.58,36.48],
                       [126.34,36.88],[126.42,37.30]];
            return pts.map(function (pt, i) {
                var p = routeMapProject(pt[1], pt[0]);
                return (i === 0 ? "M" : "L") + p.x.toFixed(1) + " " + p.y.toFixed(1);
            }).join(" ") + " Z";
        }
        var grid = [];
        [126.5, 126.75, 127.0, 127.25, 127.5].forEach(function (lon) {
            var p = routeMapProject(37, lon);
            grid.push('<line x1="' + p.x + '" y1="0" x2="' + p.x + '" y2="340"/><text x="' + (p.x + 3) + '" y="334" fill="#64748b" font-size="8" font-family="monospace">' + lon.toFixed(2) + '°E</text>');
        });
        [36.5, 37.0, 37.5].forEach(function (lat) {
            var p = routeMapProject(lat, 127);
            grid.push('<line x1="0" y1="' + p.y + '" x2="460" y2="' + p.y + '"/><text x="5" y="' + (p.y - 4) + '" fill="#64748b" font-size="8" font-family="monospace">' + lat.toFixed(1) + '°N</text>');
        });
        var refs = [["서울",37.567,126.978],["인천",37.456,126.705],["대전",36.350,127.385],["청주",36.642,127.489]].map(function (r) {
            var p = routeMapProject(r[1], r[2]);
            return '<g opacity="0.55"><circle cx="' + p.x + '" cy="' + p.y + '" r="2.2" fill="#94a3b8"/><text x="' + (p.x + 5) + '" y="' + (p.y + 3) + '" fill="#94a3b8" font-size="8.5" font-weight="700">' + r[0] + '</text></g>';
        }).join("");

        var svgParts = [
            '<defs><linearGradient id="route-map-sea" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0a2138"/><stop offset="1" stop-color="#050d1d"/></linearGradient></defs>',
            '<rect x="0" y="0" width="460" height="340" fill="url(#route-map-sea)"/>',
            '<g id="route-map-world">',
            '<path d="' + landPath() + '" fill="#102a42" stroke="#2b587d" stroke-width="1.4"/>',
            '<g stroke="#1e3a56" stroke-width="0.8" stroke-dasharray="3 5">' + grid.join("") + '</g>',
            refs
        ];

        nodes.forEach(function (nd) {
            var hasPend = nd.row.pend > 0;
            var selected = nd.row.center === routeMapSelectedCenter;
            var cx = (origin.x + nd.x) / 2;
            var cy = Math.min(origin.y, nd.y) - Math.max(18, Math.abs(origin.x - nd.x) * 0.13);
            nd.ctrl = { x: cx, y: cy };
            svgParts.push('<path class="route-map-route' + (hasPend ? " is-pending" : "") + (selected ? " is-selected" : "") +
                '" d="M ' + origin.x + ' ' + origin.y + ' Q ' + cx + ' ' + cy + ' ' + nd.x + ' ' + nd.y +
                '" stroke="' + (selected ? "#38bdf8" : (hasPend ? "#f59e0b" : "#10b981")) +
                '" stroke-width="' + (selected ? "3.4" : (hasPend ? "2.4" : "1.8")) + '" opacity="' + (selected ? "1" : "0.82") + '"/>');
        });

        /* Penanda truk berikutnya: posisi pada kurva diturunkan dari
           selisih jadwal, diberi pulse, bukan GPS. */
        if (overallNext) {
            var nextNode = nodes.filter(function (nd) { return nd.row.center === overallNext.row.center; })[0];
            if (nextNode) {
                var mins = parseClockMinutes(overallNext.item.schedTime);
                var now = new Date();
                var diff = mins === null ? 90 : mins - (now.getHours() * 60 + now.getMinutes());
                var t = diff > 120 ? 0.10 : (diff > 0 ? 0.10 + (1 - diff / 120) * 0.42 : Math.min(0.88, 0.55 + (-diff) / 240));
                var mt = 1 - t;
                var px = mt * mt * origin.x + 2 * mt * t * nextNode.ctrl.x + t * t * nextNode.x;
                var py = mt * mt * origin.y + 2 * mt * t * nextNode.ctrl.y + t * t * nextNode.y;
                var dx = 2 * mt * (nextNode.ctrl.x - origin.x) + 2 * t * (nextNode.x - nextNode.ctrl.x);
                var dy = 2 * mt * (nextNode.ctrl.y - origin.y) + 2 * t * (nextNode.y - nextNode.ctrl.y);
                var angle = Math.atan2(dy, dx) * 180 / Math.PI;
                svgParts.push(
                    '<g class="route-map-next-marker" aria-label="Penanda estimasi truk berikutnya">' +
                    '<circle cx="' + px + '" cy="' + py + '" r="10" fill="none" stroke="#7dd3fc" stroke-width="2" opacity="0.8">' +
                        '<animate attributeName="r" values="8;15;8" dur="2.2s" repeatCount="indefinite"/>' +
                        '<animate attributeName="opacity" values="0.85;0.15;0.85" dur="2.2s" repeatCount="indefinite"/></circle>' +
                    '<g transform="translate(' + px + ' ' + py + ') rotate(' + angle.toFixed(1) + ')">' +
                        '<rect x="-10" y="-6" width="13" height="11" rx="2" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.4"/>' +
                        '<path d="M3 -3h4l3 4v4H3z" fill="#38bdf8" stroke="#075985" stroke-width="1.2"/>' +
                        '<circle cx="-5" cy="7" r="2.4" fill="#0f172a" stroke="#e0f2fe"/><circle cx="6" cy="7" r="2.4" fill="#0f172a" stroke="#e0f2fe"/>' +
                    '</g></g>'
                );
            }
        }

        svgParts.push(
            '<g class="route-map-origin"><circle cx="' + origin.x + '" cy="' + origin.y + '" r="8" fill="#0ea5e9" stroke="#ffffff" stroke-width="2.2"/>' +
            '<rect x="' + (origin.x - 52) + '" y="' + (origin.y + 12) + '" width="104" height="22" rx="7" fill="#082f49" stroke="#38bdf8"/>' +
            '<text x="' + origin.x + '" y="' + (origin.y + 27) + '" text-anchor="middle" fill="#e0f2fe" font-size="10.5" font-weight="800">음성3공장 (출발)</text></g>'
        );

        nodes.forEach(function (nd) {
            var rw = nd.row;
            var hasPend = rw.pend > 0;
            var selected = rw.center === routeMapSelectedCenter;
            var fillCol = hasPend ? "#f59e0b" : "#10b981";
            var badgeBg = selected ? "#075985" : (hasPend ? "#451a03" : "#064e3b");
            var badgeStroke = selected ? "#7dd3fc" : (hasPend ? "#fbbf24" : "#34d399");
            var lx = nd.label.x, ly = nd.label.y, labelW = nd.label.w;
            svgParts.push(
                '<g class="route-map-node" data-map-center="' + esc(rw.center) + '" tabindex="0" role="button" aria-label="Detail tujuan ' + esc(rw.center) + '">' +
                    '<line x1="' + nd.x + '" y1="' + nd.y + '" x2="' + (lx + labelW / 2) + '" y2="' + (ly + 10.5) + '" stroke="' + badgeStroke + '" stroke-width="0.8" opacity="0.55"/>' +
                    '<circle class="route-map-hit" cx="' + nd.x + '" cy="' + nd.y + '" r="19"/>' +
                    '<circle class="route-map-dot" cx="' + nd.x + '" cy="' + nd.y + '" r="' + (selected ? "8" : "6.5") + '" fill="' + fillCol + '" stroke="#ffffff" stroke-width="2"/>' +
                    '<rect x="' + lx + '" y="' + ly + '" width="' + labelW + '" height="21" rx="7" fill="' + badgeBg + '" stroke="' + badgeStroke + '" stroke-width="' + (selected ? "1.8" : "1") + '"/>' +
                    '<text x="' + (lx + labelW / 2) + '" y="' + (ly + 14.5) + '" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="800">' + esc(nd.labelText) + '</text>' +
                '</g>'
            );
        });
        if (!nodes.length) {
            svgParts.push('<text x="230" y="170" text-anchor="middle" fill="#cbd5e1" font-size="14" font-weight="800">Belum ada rute pada filter ini</text>');
        }
        svgParts.push('</g>');
        setHTML("coupang-route-svg", svgParts.join(""));
        initRouteMapGestures();
        clampRouteMapView();
        applyRouteMapTransform();

        document.querySelectorAll("#coupang-route-svg .route-map-node").forEach(function (node) {
            node.addEventListener("click", function () { selectRouteMapCenter(node.dataset.mapCenter); });
            node.addEventListener("keydown", function (ev) {
                if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    routeMapSuppressClickUntil = 0;
                    selectRouteMapCenter(node.dataset.mapCenter);
                }
            });
        });

        var selectedRow = filteredRows.filter(function (rw) { return rw.center === routeMapSelectedCenter; })[0] || null;
        renderRouteMapDetail(selectedRow, Boolean(overallNext && selectedRow && overallNext.row.center === selectedRow.center));

        setHTML("map-node-pills", filteredRows.map(function (rw) {
            var hasPend = rw.pend > 0;
            var selected = rw.center === routeMapSelectedCenter;
            return '<button type="button" data-map-pill="' + esc(rw.center) + '" aria-pressed="' + selected + '" class="map-chip-btn border font-bold ' +
                (selected ? "bg-sky-400 text-slate-950 border-sky-200" :
                    (hasPend ? "bg-amber-400/18 border-amber-300/40 text-amber-200" : "bg-emerald-400/18 border-emerald-300/40 text-emerald-200")) + '">' +
                '<span class="inline-flex items-center gap-1.5 min-w-0"><span class="w-1.5 h-1.5 rounded-full shrink-0 ' + (hasPend ? "bg-amber-400" : "bg-emerald-400") + '"></span><span>' + esc(rw.center) + '</span></span>' +
                '<span class="font-mono text-[10px] opacity-90 shrink-0">(' + (rw.done + rw.pend) + 'R · ' + rw.totalP + ' P)</span>' +
            '</button>';
        }).join(""));
        document.querySelectorAll("[data-map-pill]").forEach(function (btn) {
            btn.addEventListener("click", function () {
                routeMapSuppressClickUntil = 0;
                selectRouteMapCenter(btn.dataset.mapPill);
            });
        });
    }

    function renderCentersTab() {
        var dObj = getDay(state.date);
        var map = {};
        function ensure(c) {
            var k = c || "Lainnya";
            if (!map[k]) map[k] = { center: k, done: 0, pend: 0, doneP: 0, pendP: 0, totalP: 0, pendingItems: [] };
            return map[k];
        }
        dObj.completed.forEach(function (c) {
            var r = ensure(c.center); r.done += 1; r.doneP += getTotalItemPallets(c); r.totalP += getTotalItemPallets(c);
        });
        dObj.pending.forEach(function (p) {
            var r = ensure(p.center); r.pend += 1; r.pendP += getTotalItemPallets(p); r.totalP += getTotalItemPallets(p); r.pendingItems.push(p);
        });

        var rows = Object.keys(map).map(function (k) { return map[k]; });
        var totRit = 0, doneRit = 0, pendRit = 0;
        renderCoupangRouteMap(rows);

        if (rows.length === 0) {
            setHTML("centers-cards-list", '<div class="rounded-2xl border border-white/80 bg-white/60 p-4 text-center text-xs text-slate-600">Belum ada rit jurusan pada ' + esc(state.date) + '.</div>');
        } else {
            setHTML("centers-cards-list", rows.map(function (rw) {
                var t = rw.done + rw.pend;
                totRit += t; doneRit += rw.done; pendRit += rw.pend;
                var kmInfo = resolveKakaoMapRoute(rw.center);
                var hasPend = rw.pend > 0;
                return '<div class="rounded-2xl border border-white/85 bg-white/70 p-3 flex items-center justify-between gap-2.5">' +
                    '<div onclick="WMS.filterDispatchByCenter(\'' + esc(rw.center) + '\')" class="min-w-0 flex-1 cursor-pointer">' +
                        '<div class="flex items-center gap-1.5 flex-wrap">' +
                            '<span class="w-2 h-2 rounded-full shrink-0 ' + (hasPend ? "bg-amber-500" : "bg-emerald-500") + '"></span>' +
                            '<strong class="text-[13px] text-slate-900 break-words">' + esc(rw.center) + '</strong>' +
                        '</div>' +
                        '<div class="text-[11px] text-slate-600 mt-0.5 truncate">' + esc(kmInfo.label) + '</div>' +
                        '<div class="flex items-center gap-1.5 flex-wrap mt-1.5">' +
                            '<span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-800 whitespace-nowrap">' + t + ' Rit</span>' +
                            '<span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/18 text-emerald-900 whitespace-nowrap">Selesai: ' + rw.done + '</span>' +
                            '<span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ' + (hasPend ? "bg-amber-500/20 text-amber-900" : "bg-slate-100 text-slate-400") + '">Sisa: ' + rw.pend + '</span>' +
                        '</div>' +
                    '</div>' +
                    '<div class="flex flex-col items-end gap-1.5 shrink-0">' +
                        '<span class="font-mono text-sm font-black text-sky-700 whitespace-nowrap">' + (t * PALLETS_PER_RIT) + ' P</span>' +
                        '<button type="button" onclick="WMS.openKakaoMapWithCopy(\'' + esc(rw.center) + '\')" class="h-[40px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-amber-400/30 hover:bg-amber-400/45 text-amber-950 text-[11px] font-extrabold whitespace-nowrap">' + SVG_NAV + ' KakaoMap</button>' +
                    '</div>' +
                '</div>';
            }).join(""));
        }

        setText("jur-total-centers", String(rows.length));
        setText("jur-total-rits", totRit + " Rit");
        setHTML("jur-rit-sub", '<div class="text-emerald-300">Selesai: ' + doneRit + '</div><div class="text-amber-200">Sisa: ' + pendRit + '</div>');
        setText("jur-total-pallets", (totRit * PALLETS_PER_RIT) + " P");
        setHTML("jur-pal-sub", '<div class="text-emerald-300">Selesai: ' + (doneRit * PALLETS_PER_RIT) + ' P</div><div class="text-amber-200">Sisa: ' + (pendRit * PALLETS_PER_RIT) + ' P</div>');
    }

    function renderReportsTab() {
        var dObj = getDay(state.date);
        var v = dObj.verification || {};
        setVal("ver-worker", v.worker || "리즈키");
        setVal("ver-supervisor", v.supervisor || "과장님 / 이주용");
        setVal("ver-status", v.status || "Draft");
        setVal("ver-note", v.note || "");

        document.querySelectorAll("#report-type-seg .seg-btn").forEach(function (btn) {
            var active = btn.dataset.rtype === reportTypeMode;
            btn.className = "seg-btn py-1.5 px-2 rounded-xl text-[11.5px] font-bold transition whitespace-nowrap " +
                (active ? "bg-white text-slate-900 shadow-xs" : "text-slate-600");
        });

        var badge = el("verify-badge");
        if (badge) {
            badge.textContent = v.status || "Draft";
            badge.className = "font-mono text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border border-white/70 whitespace-nowrap shrink-0 " +
                ((v.status || "").indexOf("Terverifikasi") !== -1 ? "bg-emerald-500/18 text-emerald-900" : "bg-sky-500/18 text-sky-800");
        }

        setText("report-preview", buildReportText(dObj, reportTypeMode));
        setText("archive-count-badge", state.archives.length + " Arsip");

        if (!state.archives || state.archives.length === 0) {
            setHTML("archive-list", '<p class="text-xs text-slate-600">Belum ada arsip tersimpan. Tekan <strong>Tutup &amp; Arsipkan</strong> di atas.</p>');
        } else {
            setHTML("archive-list", state.archives.map(function (ar) {
                return '<div class="bg-white/70 rounded-2xl p-3 border border-white/85 border-l-4 border-l-emerald-500">' +
                    '<div class="flex items-center justify-between mb-1.5">' +
                        '<strong class="font-mono text-xs text-slate-900">' + esc(ar.date) + '</strong>' +
                        '<span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/18 text-emerald-900 whitespace-nowrap">' + esc(ar.status || "Terverifikasi") + '</span>' +
                    '</div>' +
                    '<div class="flex flex-wrap gap-1.5 mb-2">' +
                        '<span class="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-sky-500/18 text-sky-800 whitespace-nowrap">입고: ' + (ar.inbound || 0) + ' P</span>' +
                        '<span class="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-900 whitespace-nowrap">출고: ' + (ar.outbound || 0) + ' P (' + ar.doneRit + '/' + ar.totalRit + ' Rit)</span>' +
                        '<span class="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-800 whitespace-nowrap">Sisa: ' + ar.closing + ' P</span>' +
                    '</div>' +
                    '<div class="flex flex-wrap gap-1.5">' +
                        '<button type="button" onclick="WMS.openArchiveDetail(\'' + esc(ar.id) + '\',\'culgo\')" class="px-2.5 py-1 rounded-xl bg-amber-500/20 text-amber-900 text-[11px] font-bold whitespace-nowrap">Lap. 출고</button>' +
                        '<button type="button" onclick="WMS.openArchiveDetail(\'' + esc(ar.id) + '\',\'ibgo\')" class="px-2.5 py-1 rounded-xl bg-sky-500/18 text-sky-800 text-[11px] font-bold whitespace-nowrap">Lap. 입고</button>' +
                        '<button type="button" onclick="WMS.loadArchive(\'' + esc(ar.id) + '\')" class="px-2.5 py-1 rounded-xl bg-emerald-500/18 text-emerald-900 text-[11px] font-bold whitespace-nowrap">Muat</button>' +
                        '<button type="button" onclick="WMS.deleteArchive(\'' + esc(ar.id) + '\')" class="px-2.5 py-1 rounded-xl bg-red-500/15 text-red-800 text-[11px] font-bold whitespace-nowrap">Hapus</button>' +
                    '</div>' +
                '</div>';
            }).join(""));
        }
    }

    function renderMasterTab() {
        var sum = calcSummary(getDay(state.date));
        setVal("master-other-label", getOtherLabel());
        setText("master-fleet-count", state.fleetMaster.length + " Armada");
        setHTML("master-fleet-list", state.fleetMaster.map(function (fl) {
            var telHref = buildTelHref(fl.phone);
            return '<div class="py-1.5 px-1 flex items-center justify-between gap-2 text-xs">' +
                '<div class="min-w-0"><strong class="font-mono text-slate-900">' + esc(fl.plate) + '</strong> · ' + esc(fl.driver) + (fl.phone ? ' <span class="font-mono text-slate-600">(' + esc(fl.phone) + ')</span>' : '') + '</div>' +
                '<div class="flex items-center gap-1 shrink-0">' +
                    (telHref ? '<a href="' + telHref + '" class="p-1.5 rounded-xl bg-emerald-500/18 text-emerald-800" title="Call">' + SVG_PHONE + '</a>' : '') +
                    '<button type="button" onclick="WMS.deleteMasterFleet(\'' + esc(fl.id) + '\')" class="px-2 py-1 rounded-xl bg-red-500/15 text-red-800 font-bold">&times;</button>' +
                '</div>' +
            '</div>';
        }).join(""));

        var kmDict = state.kakaoMapDict || defaultKakaoMapDict();
        setHTML("kakaomap-dict-list", Object.keys(kmDict).map(function (k) {
            var item = kmDict[k] || {};
            return '<div class="py-2 px-1 flex items-center justify-between gap-2 text-xs">' +
                '<div class="min-w-0">' +
                    '<div class="font-extrabold text-slate-900 truncate">' + esc(k) + ' <span class="font-normal text-slate-600">→ ' + esc(item.query || k) + '</span></div>' +
                    (item.url ? '<div class="font-mono text-[10px] text-sky-700 truncate">' + esc(item.url) + '</div>' : '<div class="text-[10px] text-slate-400">Rute otomatis dari 음성3공장</div>') +
                '</div>' +
                '<div class="flex items-center gap-1 shrink-0">' +
                    '<button type="button" onclick="WMS.openKakaoMapWithCopy(\'' + esc(k) + '\')" class="px-2 py-1 rounded-xl bg-amber-400/25 text-amber-950 text-[10.5px] font-extrabold whitespace-nowrap">Cek</button>' +
                    '<button type="button" onclick="WMS.editKakaoMapEntry(\'' + esc(k) + '\')" class="px-2 py-1 rounded-xl bg-white/80 text-slate-700 text-[10.5px] font-bold">Edit</button>' +
                    '<button type="button" onclick="WMS.deleteKakaoMapEntry(\'' + esc(k) + '\')" class="px-2 py-1 rounded-xl bg-red-500/15 text-red-800 font-bold">&times;</button>' +
                '</div>' +
            '</div>';
        }).join(""));

    }

    function renderAll() {
        renderHeaderAndWidgets();
        publishWidgetData();
        renderAdvisor();
        renderQuickConsole();
        renderDispatchLists();
        renderMatrixTab();
        renderCentersTab();
        renderReportsTab();
        renderMasterTab();
        renderStorageStatus();
    }

    setInterval(function () {
        setText("live-clock", nowHHMM());
        var freshToday = getLocalTodayISO();
        if (freshToday !== TODAY_OPERATIONAL) {
            var wasOnToday = state.date === TODAY_OPERATIONAL;
            TODAY_OPERATIONAL = freshToday;
            if (wasOnToday) {
                changeDate(freshToday);
                toast("Hari operasional berganti: " + freshToday);
            } else {
                renderAll();
            }
        }
    }, 15000);

    function collectPeriodDays(period) {
        var target = state.date;
        var allKeys = Object.keys(state.days).sort();
        if (period === "daily") return [getDay(target)];
        if (period === "monthly") {
            var ym = target.slice(0, 7);
            var mKeys = allKeys.filter(function (k) { return k.indexOf(ym) === 0; });
            return (mKeys.length ? mKeys : [target]).map(getDay);
        }
        var p = target.split("-").map(Number);
        var endDt = new Date(p[0], (p[1] || 1) - 1, p[2] || 1);
        var startDt = new Date(endDt.getFullYear(), endDt.getMonth(), endDt.getDate() - 6);
        var startStr = startDt.getFullYear() + "-" + String(startDt.getMonth() + 1).padStart(2, "0") + "-" + String(startDt.getDate()).padStart(2, "0");
        var wKeys = allKeys.filter(function (k) { return k >= startStr && k <= target; });
        return (wKeys.length ? wKeys : [target]).map(getDay);
    }

    var photoPreview = null;
    function isValidPhotoDate(s) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return false;
        var p = s.split("-").map(Number);
        var d = new Date(p[0], p[1] - 1, p[2]);
        return d.getFullYear() === p[0] && d.getMonth() === p[1] - 1 && d.getDate() === p[2];
    }
    function sanitizePhotoNumbers(parsed) {
        var fixed = false;
        var clean = function (v) {
            var n = Number(v) || 0;
            var c = Math.max(0, Math.round(n));
            if (c !== n) fixed = true;
            return c;
        };
        ["inbound", "outbound"].forEach(function (k) {
            if (!parsed[k] || typeof parsed[k] !== "object") parsed[k] = {};
            ROOM_IDS.forEach(function (r) { parsed[k][r] = clean(parsed[k][r]); });
        });
        ["nightProd", "dayProd", "coldOut"].forEach(function (k) {
            if (!parsed[k] || typeof parsed[k] !== "object") parsed[k] = {};
            parsed[k].blue = clean(parsed[k].blue);
            parsed[k].white = clean(parsed[k].white);
        });
        parsed.inboundTotal = clean(parsed.inboundTotal);
        parsed.outboundTotal = clean(parsed.outboundTotal);
        return fixed;
    }
    function renderPhotoPreview(parsed) {
        var warns = [];
        var photoFixed = sanitizePhotoNumbers(parsed);
        if (photoFixed) warns.push("Peringatan: Ada angka desimal/negatif dari pembacaan foto, sudah dibulatkan dan dibatasi minimal 0. Periksa kembali angkanya.");
        var sumRooms = function (m) { return ROOM_IDS.reduce(function (a, r) { return a + (Number(m && m[r]) || 0); }, 0); };
        var outSum = sumRooms(parsed.outbound), inSum = sumRooms(parsed.inbound);
        var outTot = Number(parsed.outboundTotal) || 0, inTot = Number(parsed.inboundTotal) || 0;
        var prodTot = (Number(parsed.nightProd && parsed.nightProd.blue) || 0) + (Number(parsed.nightProd && parsed.nightProd.white) || 0) +
                      (Number(parsed.dayProd && parsed.dayProd.blue) || 0) + (Number(parsed.dayProd && parsed.dayProd.white) || 0);
        if (!outTot && outSum > 0) warns.push("Peringatan: 합계 출고 terbaca 0 padahal 출고 per kamar " + outSum + "P. Total mungkin gagal terbaca, periksa foto.");
        if (!inTot && inSum > 0) warns.push("Peringatan: 합계 입고 terbaca 0 padahal 입고 per kamar " + inSum + "P. Total mungkin gagal terbaca, periksa foto.");
        if (!outTot && !inTot && !outSum && !inSum) warns.push("Peringatan: Semua 합계 dan per kamar terbaca 0. Foto mungkin gagal dibaca, periksa kembali.");
        if (outTot && outSum !== outTot) warns.push("출고 per kamar " + outSum + "P ≠ 합계 " + outTot + "P");
        if (inTot && inSum !== inTot) warns.push("입고 per kamar " + inSum + "P ≠ 합계 " + inTot + "P");
        if (inTot && prodTot && inTot !== prodTot) warns.push("입고 " + inTot + "P ≠ produksi 야간+주간 " + prodTot + "P");
        var dateValid = isValidPhotoDate(parsed.date);
        var photoFuture = false;
        if (dateValid) {
            var limit = new Date(); limit.setDate(limit.getDate() + 1);
            photoFuture = parsed.date > getLocalTodayISO(limit);
            if (photoFuture) warns.push("Diblokir: Tanggal terbaca " + parsed.date + " lebih dari 1 hari di masa depan. Impor diblokir; periksa tanggal laporan.");
        }
        var notes = [];
        if (!dateValid) warns.push("Diblokir: Tanggal terbaca tidak valid (" + (parsed.date || "kosong") + "). Impor diblokir; foto ulang laporan agar tanggal terbaca benar.");
        var existing = (dateValid && state.days[parsed.date] && state.days[parsed.date].photoReport) || null;
        if (existing) {
            var diffOutRooms = ROOM_IDS.filter(function (r) {
                return (Number(existing.outbound && existing.outbound[r]) || 0) !== (Number(parsed.outbound && parsed.outbound[r]) || 0);
            });
            var hasStoredInbound = !!(existing.inbound && typeof existing.inbound === "object");
            var diffInRooms = hasStoredInbound ? ROOM_IDS.filter(function (r) {
                return (Number(existing.inbound[r]) || 0) !== (Number(parsed.inbound && parsed.inbound[r]) || 0);
            }) : [];
            if (diffOutRooms.length || diffInRooms.length || existing.inboundTotal !== inTot) {
                var diffParts = [];
                if (diffInRooms.length) diffParts.push("입고 kamar " + diffInRooms.map(function (r) { return "K" + r; }).join(","));
                if (diffOutRooms.length) diffParts.push("출고 kamar " + diffOutRooms.map(function (r) { return "K" + r; }).join(","));
                if (existing.inboundTotal !== inTot) diffParts.push("total 입고 " + (Number(existing.inboundTotal) || 0) + "P → " + inTot + "P");
                warns.push("Peringatan: Tanggal ini sudah punya impor foto sebelumnya dengan angka berbeda (" + diffParts.join("; ") + "). Periksa versi mana yang benar.");
            } else if (!hasStoredInbound) {
                notes.push("Impor sebelumnya dari versi lama belum menyimpan 입고 per kamar, jadi distribusi kamar tidak bisa dibandingkan otomatis. Cek 입고 per kamar manual sebelum menerapkan.");
            }
        }
        var roomLine = function (label, m) {
            return label + ": " + ROOM_IDS.map(function (r) { return "K" + r + " " + (Number(m && m[r]) || 0) + "P"; }).join(" · ");
        };
        setHTML("photo-preview-box",
            "<div class='font-extrabold'>Tanggal terbaca: " + esc(parsed.date || "?") + "</div>" +
            "<div>" + esc(roomLine("입고 masuk", parsed.inbound)) + " = <b>" + inSum + "P</b></div>" +
            "<div>" + esc(roomLine("출고 keluar", parsed.outbound)) + " = <b>" + outSum + "P</b></div>" +
            "<div>야간 생산 청 " + (Number(parsed.nightProd && parsed.nightProd.blue) || 0) + "P · 백 " + (Number(parsed.nightProd && parsed.nightProd.white) || 0) + "P</div>" +
            "<div>주간 생산 청 " + (Number(parsed.dayProd && parsed.dayProd.blue) || 0) + "P · 백 " + (Number(parsed.dayProd && parsed.dayProd.white) || 0) + "P</div>" +
            (warns.length ? "<div class='text-red-700 font-bold mt-1'>" + warns.map(function (w) { return (w.indexOf("Diblokir:") === 0 ? SVG_BLOCK : SVG_ALERT) + " " + esc(w); }).join("<br>") + "</div>"
                          : "<div class='text-emerald-700 font-bold mt-1'>" + SVG_CHECK + " Total konsisten.</div>") +
            (notes.length ? "<div class='text-amber-700 font-bold mt-1'>" + notes.map(esc).join("<br>") + "</div>" : "") +
            "<div class='text-slate-600 mt-1'>Diterapkan: 입고 per kamar + produksi ke tanggal tersebut. 출고 disimpan sebagai catatan pembanding, tidak mengurangi stok dua kali.</div>");
        var btn = el("btn-photo-apply");
        if (btn) {
            btn.disabled = !dateValid || photoFuture;
            btn.textContent = !dateValid ? "Tanggal tidak valid" : (photoFuture ? "Tanggal masa depan" : "Terapkan ke " + parsed.date);
        }
    }

    /* Tombol melayang kembali ke atas saja (v4.5). Tombol Home dibuang
       karena dobel fungsi dengan dock navigasi bawah. */
    function scrollTopFloat() {
        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        try { window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); }
        catch (e) { window.scrollTo(0, 0); }
    }
    function updateFloatTop() {
        var b = el("btn-float-top");
        if (b) b.classList.toggle("float-hidden", (window.scrollY || document.documentElement.scrollTop || 0) < 650);
    }

    window.WMS = {
        switchTab: switchTab,
        changeDate: changeDate,
        shiftDate: shiftDate,
        jumpToOperationalToday: function () { changeDate(getOperationalToday()); },
        goHomeToday: function () {
            var wasDifferentDate = state.date !== getOperationalToday();
            if (wasDifferentDate) {
                changeDate(getOperationalToday());
            }
            switchTab("dispatch");
            if (wasDifferentDate) {
                toast("Kembali ke Dispatch · Hari Ini (" + TODAY_OPERATIONAL + ")");
            }
        },
        scrollTopFloat: scrollTopFloat,
        toast: toast,
        hideToast: function () { showEl("ios-toast", false); },
        renderAll: renderAll,
        renderReportsTab: renderReportsTab,
        closeModal: function (id) {
            var m = el(id);
            if (!m || m.classList.contains("hidden")) return;
            m.classList.add("is-closing");
            setTimeout(function () {
                m.classList.remove("is-closing");
                m.classList.add("hidden");
            }, 200);
        },

        setModalPallets: function (inputId, val) {
            var inp = el(inputId);
            if (inp) inp.value = Number(val) || 18;
        },

        toggleQuickSplit: function () {
            quickSplitMode = !quickSplitMode;
            renderQuickConsole();
        },

        onQuickSplitInput: function () {
            renderQuickConsole();
        },

        togglePendingItemSplit: function (id) {
            var dObj = getDay(state.date);
            var it = dObj.pending.find(function (p) { return p.id === id; });
            if (!it) return;
            if (hasValidSplit(it)) {
                var tot = getTotalItemPallets(it);
                var primaryRoom = it.roomSplits[0].room || "3";
                delete it.roomSplits;
                it.room = primaryRoom;
                it.pallets = tot;
            } else {
                var curTot = Math.max(2, Number(it.pallets) || 6);
                var halfA = Math.ceil(curTot / 2);
                var halfB = Math.max(1, curTot - halfA);
                var rA = (it.room && it.room !== "unset") ? it.room : "3";
                var rB = rA === "3" ? "4" : "3";
                it.roomSplits = [
                    { room: rA, pallets: halfA },
                    { room: rB, pallets: halfB }
                ];
                it.pallets = halfA + halfB;
            }
            saveState();
            renderAll();
        },

        setPendingSplitPart: function (id, idx, field, val) {
            var dObj = getDay(state.date);
            var it = dObj.pending.find(function (p) { return p.id === id; });
            if (!it || !hasValidSplit(it) || !it.roomSplits[idx]) return;
            if (field === "room") {
                it.roomSplits[idx].room = val;
            } else if (field === "pallets") {
                it.roomSplits[idx].pallets = Math.max(1, Math.min(50, Number(val) || 1));
            }
            it.pallets = getTotalItemPallets(it);
            saveState();
            renderHeaderAndWidgets();
            renderAdvisor();
            renderDispatchLists();
        },

        toggleModalSplit: function (prefix) {
            if (prefix === "add") {
                addModalSplitMode = !addModalSplitMode;
                showEl("add-normal-room-box", !addModalSplitMode);
                showEl("add-split-room-box", addModalSplitMode);
                var btnA = el("btn-add-split-toggle");
                if (btnA) btnA.textContent = addModalSplitMode ? "Kembali 1 Kamar" : "+ Pecah Kamar (Darurat)";
                this.refreshModalSplitTotal("add");
            } else {
                editModalSplitMode = !editModalSplitMode;
                showEl("edit-normal-room-box", !editModalSplitMode);
                showEl("edit-split-room-box", editModalSplitMode);
                var btnE = el("btn-edit-split-toggle");
                if (btnE) btnE.textContent = editModalSplitMode ? "Kembali 1 Kamar" : "+ Pecah Kamar (Darurat)";
                this.refreshModalSplitTotal("edit");
            }
        },

        refreshModalSplitTotal: function (prefix) {
            var qA = Math.max(1, Number(el(prefix + "-split-qty-a") ? el(prefix + "-split-qty-a").value : 3) || 1);
            var qB = Math.max(1, Number(el(prefix + "-split-qty-b") ? el(prefix + "-split-qty-b").value : 3) || 1);
            setText(prefix + "-split-total-label", "Total: " + (qA + qB) + " P");
        },

        openKakaoMapWithCopy: function (centerName) {
            var km = resolveKakaoMapRoute(centerName);
            var copyPayload = km.label + (km.isCustom ? " (" + km.href + ")" : "");
            copyText(copyPayload, "Alamat disalin: " + km.label);
            try { window.open(km.href, "_blank", "noopener,noreferrer"); } catch (e) {}
        },

        openSmsTemplateModal: function (listType, id) {
            var dObj = getDay(state.date);
            var arr = listType === "completed" ? dObj.completed : dObj.pending;
            var it = arr.find(function (x) { return x.id === id; });
            if (!it) return;
            activeSmsTarget = it;
            setText("sms-modal-title", "Pesan ke Supir: " + (it.driver || "-") + " (" + (it.plate || "") + ")");
            this.selectSmsTemplate("eta");
            showEl("sms-template-modal", true);
        },

        selectSmsTemplate: function (tplType) {
            if (!activeSmsTarget) return;
            var msg = buildDriverSmsTemplate(activeSmsTarget, tplType);
            setVal("sms-modal-body", msg);
            var launch = el("sms-modal-launch");
            if (launch) {
                var clean = sanitizePhone(activeSmsTarget.phone);
                launch.href = (clean ? "sms:" + clean + "?body=" : "sms:?body=") + encodeURIComponent(msg);
            }
        },

        copySmsModalBody: function () {
            var ta = el("sms-modal-body");
            copyText(ta ? ta.value : "", "Pesan bahasa Korea disalin ke clipboard.");
        },

        setDispatchSectionFilter: function (mode) {
            dispatchSectionFilter = mode || "all";
            renderDispatchLists();
        },

        toggleStokLangsungMode: function () {
            state.stokLangsungMode = !state.stokLangsungMode;
            saveState();
            renderMatrixTab();
            toast(state.stokLangsungMode ? "Mode +Stok Langsung aktif (menambah ke MASUK)." : "Mode Set Ulang MASUK aktif.");
        },

        updateShiftSheetCell: function (rowKey, colorKey, rawVal) {
            var dObj = getDay(state.date);
            if (!dObj.shiftSheet[rowKey]) dObj.shiftSheet[rowKey] = { blue: "", white: "" };
            var clean = rawVal === "" ? "" : Math.max(0, Number(rawVal) || 0);
            dObj.shiftSheet[rowKey][colorKey] = clean;
            saveState();

            var bVal = dObj.shiftSheet[rowKey].blue !== "" ? Number(dObj.shiftSheet[rowKey].blue) : 0;
            var wVal = dObj.shiftSheet[rowKey].white !== "" ? Number(dObj.shiftSheet[rowKey].white) : 0;
            setText("sh-tot-" + rowKey, (bVal + wVal) + " P");

            var grand = 0;
            SHIFT_SHEET_ROWS.forEach(function (rw) {
                var c = dObj.shiftSheet[rw.key] || { blue: "", white: "" };
                grand += (c.blue !== "" ? Number(c.blue) : 0) + (c.white !== "" ? Number(c.white) : 0);
            });
            setText("shift-sheet-badge", "Total: " + grand + " P");
            renderHeaderAndWidgets();
            renderReportsTab();
        },

        syncCulgoToShiftSheet: function () {
            var dObj = getDay(state.date);
            autoSyncColdOutFromCompleted(dObj);
            saveState();
            renderShiftSheetTable();
            renderHeaderAndWidgets();
            renderReportsTab();
            toast("냉동 출고 disinkronkan: 청 " + dObj.shiftSheet.coldOut.blue + " P · 백 " + dObj.shiftSheet.coldOut.white + " P");
        },

        saveShiftSheet: function () {
            saveState();
            renderAll();
            toast("Rekap Produksi & Stok (청 / 백) tersinkron ke Dispatch & Laporan.");
        },

        setPendingSearch: function (q) { pendingSearchQuery = String(q || ""); renderDispatchLists(); },
        clearPendingSearch: function () { pendingSearchQuery = ""; setVal("pending-search-input", ""); renderDispatchLists(); },
        togglePendingSort: function (field) {
            if (pendingSortBy === field) pendingSortDir = pendingSortDir === "asc" ? "desc" : "asc";
            else { pendingSortBy = field; pendingSortDir = "asc"; }
            renderDispatchLists();
        },
        resetPendingFilterSort: function () {
            dispatchSectionFilter = "all"; pendingSearchQuery = ""; pendingCenterFilter = ""; pendingSortBy = "default"; pendingSortDir = "asc";
            setVal("pending-search-input", "");
            renderDispatchLists();
            toast("Filter & urutan antrean direset.");
        },
        clearPendingCenterFilter: function () { pendingCenterFilter = ""; renderDispatchLists(); },
        setMapFilter: function (mode) { mapRouteFilter = mode || "all"; renderCentersTab(); },
        zoomRouteMap: function (factor) { zoomRouteMapAt(Number(factor) || 1); },
        resetRouteMap: function () { routeMapView = { scale: 1, tx: 0, ty: 0 }; applyRouteMapTransform(); },
        selectRouteMapCenter: function (centerName) { routeMapSuppressClickUntil = 0; selectRouteMapCenter(centerName); },
        filterDispatchByCenter: function (centerName) {
            pendingCenterFilter = centerName || ""; pendingSortBy = "time"; pendingSortDir = "asc";
            switchTab("dispatch"); renderDispatchLists();
            toast("Menampilkan jadwal tujuan: " + centerName);
        },

        openStockAwalModal: function () {
            var dObj = getDay(state.date);
            setHTML("stock-awal-inputs-grid", ROOM_IDS.map(function (r) {
                var val = Number((dObj.rooms[r] && dObj.rooms[r].opening) || 0);
                return '<div class="bg-slate-50 rounded-2xl p-2.5 border border-slate-200">' +
                    '<label class="text-[11px] font-extrabold text-slate-800 block mb-1">Kamar ' + r + ' (Stock Awal)</label>' +
                    '<input type="number" min="0" id="modal-stock-awal-' + r + '" value="' + val + '" oninput="WMS.refreshStockAwalModalTotal()" class="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm font-extrabold text-center">' +
                '</div>';
            }).join(""));
            this.refreshStockAwalModalTotal();
            showEl("stock-awal-modal", true);
        },

        refreshStockAwalModalTotal: function () {
            var tot = 0;
            ROOM_IDS.forEach(function (r) {
                var inp = el("modal-stock-awal-" + r);
                tot += Math.max(0, Number(inp ? inp.value : 0) || 0);
            });
            setText("stock-awal-modal-total", tot + " P");
        },

        saveStockAwalModal: function () {
            var dObj = getDay(state.date);
            dObj.openingManuallySet = true;
            ROOM_IDS.forEach(function (r) {
                var inp = el("modal-stock-awal-" + r);
                dObj.rooms[r].opening = Math.max(0, Number(inp ? inp.value : 0) || 0);
            });
            cascadeCarryoverFrom(state.date);
            saveState();
            this.closeModal("stock-awal-modal");
            renderAll();
            toast("Stock Awal Kamar 1–6 diperbarui (" + calcSummary(dObj).totalOpening + " P).");
        },

        bulkShiftPendingTimes: function (deltaMin) {
            var dObj = getDay(state.date);
            if (dObj.pending.length === 0) { toast("Tidak ada antrean truk untuk digeser."); return; }
            var wrappedDay = false;
            dObj.pending.forEach(function (it) {
                var mins = parseClockMinutes(it.schedTime);
                if (mins === null) mins = parseClockMinutes(nowHHMM()) || 720;
                var rawNext = mins + deltaMin;
                if (rawNext < 0 || rawNext >= 1440) wrappedDay = true;
                mins = (rawNext + 1440) % 1440;
                it.schedTime = String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0");
                if (deltaMin > 0) it.isDelayed = true;
            });
            if (wrappedDay) {
                toast("Perhatian: Ada jadwal yang melewati pergantian hari (00:00).");
            }
            saveState(); renderAll();
            toast("Seluruh jadwal antrean digeser " + (deltaMin > 0 ? "+" : "") + deltaMin + " menit.");
        },

        bulkAssignRoomToUnset: function () {
            var dObj = getDay(state.date);
            var sel = el("bulk-assign-room-select");
            var targetRoom = sel ? sel.value : "3";
            var count = 0;
            dObj.pending.forEach(function (it) {
                if (!hasValidSplit(it) && (!it.room || it.room === "unset")) {
                    it.room = targetRoom;
                    count += 1;
                }
            });
            if (count === 0) { toast("Tidak ada antrean yang berstatus Belum Ditentukan."); return; }
            saveState(); renderAll();
            toast(count + " rit ditetapkan ke " + formatRoom(targetRoom) + ".");
        },

        saveKakaoMapEntry: function () {
            var keyInp = el("km-key"), queryInp = el("km-query"), urlInp = el("km-url");
            var k = keyInp ? (keyInp.value || "").trim() : "";
            if (!k) { toast("Isi Kode Jurusan terlebih dahulu."); return; }
            if (!state.kakaoMapDict) state.kakaoMapDict = defaultKakaoMapDict();
            state.kakaoMapDict[k] = {
                query: (queryInp && queryInp.value.trim()) || ("쿠팡 " + k.replace(/\(쿠팡\)/g, "").trim() + " 물류센터"),
                url: (urlInp && urlInp.value.trim()) || ""
            };
            if (keyInp) keyInp.value = "";
            if (queryInp) queryInp.value = "";
            if (urlInp) urlInp.value = "";
            saveState(); renderAll();
            toast("Kamus KakaoMap untuk " + k + " disimpan.");
        },

        editKakaoMapEntry: function (k) {
            var item = (state.kakaoMapDict || {})[k];
            if (!item) return;
            setVal("km-key", k); setVal("km-query", item.query || ""); setVal("km-url", item.url || "");
        },

        deleteKakaoMapEntry: function (k) {
            if (!state.kakaoMapDict) return;
            delete state.kakaoMapDict[k];
            saveState(); renderAll();
        },

        saveGeminiKey: function () {
            var inp = el("photo-gemini-key");
            state.aiDriveConfig.geminiApiKey = ((inp ? inp.value : "") || "").trim();
            saveState();
            renderAdvisor();
            toast(state.aiDriveConfig.geminiApiKey ? "Gemini API Key tersimpan. Pilih foto laporan untuk dibaca." : "Gemini API Key dikosongkan.");
        },

        runAiAgentAnalysis: function () {
            var dObj = getDay(state.date);
            var sum = calcSummary(dObj);
            showEl("ai-agent-banner", true);
            setText("ai-agent-banner", "Ringkasan Advisor (" + state.date + "): Sisa stok " + sum.totalClosing + " P (K3: " + sum.roomStats["3"].closeP + " P, K4: " + sum.roomStats["4"].closeP + " P) · Antrean: " + dObj.pending.length + " Rit, Selesai: " + dObj.completed.length + " Rit.");
            renderAdvisor();
        },

        runAiAgentCommand: function () {
            var promptEl = el("ai-prompt-input");
            var cmd = promptEl ? (promptEl.value || "").trim() : "";
            if (!cmd) { this.runAiAgentAnalysis(); return; }
            var dObj = getDay(state.date);
            showEl("ai-agent-banner", true);

            var loadMatch = cmd.match(/^(\d{4})\s+/);
            if (loadMatch) {
                var qInp = el("quick-cmd-input");
                if (qInp) qInp.value = cmd;
                this.runQuickLoad();
                if (promptEl) promptEl.value = "";
                setText("ai-agent-banner", "Rule-Based Agent: Eksekusi pemuatan cepat (" + cmd + ") berhasil dijalankan.");
                return;
            }

            var ibMatch = cmd.match(/(?:입고|masuk)\s*k?([1-6])\s*(\d+)/i);
            if (ibMatch) {
                var rm = ibMatch[1], qty = Math.max(1, parseInt(ibMatch[2], 10));
                dObj.rooms[rm].inbound = (Number(dObj.rooms[rm].inbound) || 0) + qty;
                dObj.stockLogs.unshift({
                    id: uid("lg-"), time: nowHHMM(), kind: "ibgo", room: rm, delta: 0,
                    label: "입고 [AI Agent] +" + qty + " P (K" + rm + " +" + qty + " P)"
                });
                saveState(); renderAll();
                if (promptEl) promptEl.value = "";
                setText("ai-agent-banner", "Rule-Based Agent: Menambahkan 입고 +" + qty + " P ke Kamar " + rm + ".");
                return;
            }

            if (state.aiDriveConfig.geminiApiKey && typeof fetch === "function") {
                var modelName = state.aiDriveConfig.geminiModel || "gemini-2.5-flash";
                var sumNow = calcSummary(dObj);
                setText("ai-agent-banner", "Menghubungi Gemini API (" + modelName + ")...");
                var reqBody = {
                    contents: [{ parts: [{ text: "Asisten cold-storage WMS (주)아이스푸드앤바인 음성3공장. Jawab singkat dalam bahasa Indonesia dengan istilah Korea operasional. Stok: " + sumNow.totalClosing + " P (K3: " + sumNow.roomStats["3"].closeP + " P, K4: " + sumNow.roomStats["4"].closeP + " P). Perintah: " + cmd }] }],
                    generationConfig: { maxOutputTokens: 2048 }
                };
                if (modelName.indexOf("2.5") !== -1) reqBody.generationConfig.thinkingConfig = { thinkingBudget: 128 };
                fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(modelName) + ":generateContent", {
                    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": state.aiDriveConfig.geminiApiKey }, body: JSON.stringify(reqBody)
                }).then(function (r) { return r.json(); }).then(function (data) {
                    var parts = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
                    var reply = parts.filter(function (p) { return p && p.text && !p.thought; }).map(function (p) { return p.text; }).join("\n").trim();
                    setText("ai-agent-banner", reply || ("Fallback Lokal: Sisa stok " + sumNow.totalClosing + " P · Antrean " + dObj.pending.length + " Rit."));
                }).catch(function () {
                    setText("ai-agent-banner", "Fallback Lokal: Sisa stok " + sumNow.totalClosing + " P · Antrean " + dObj.pending.length + " Rit.");
                });
            } else {
                setText("ai-agent-banner", "Mode Lokal Aktif: Ketik '5856 4 6' (1 kamar), '5856 3:3 4:3' (pecah 2 kamar), atau '입고 K3 25'.");
            }
        },

        undoLast: function () { undoLastMutation(); },

        openCamScanner: openCamScanner,
        camscannerIntentUrl: CAMSCANNER_INTENT_URL,
        camscannerPlayUrl: CAMSCANNER_PLAY_URL,

        openPhotoModal: function () {
            photoPreview = null;
            setVal("photo-gemini-key", state.aiDriveConfig.geminiApiKey || "");
            var btn = el("btn-photo-apply"); if (btn) btn.disabled = true;
            setHTML("photo-preview-box", "Belum ada foto dipilih.");
            showEl("photo-modal", true);
        },

        handlePhotoFile: function (inputEl) {
            var file = inputEl.files && inputEl.files[0];
            if (!file) return;
            if (!state.aiDriveConfig.geminiApiKey) {
                setHTML("photo-preview-box", SVG_ALERT + " Gemini API Key belum diisi. Isi kolom key di atas lalu ketuk Simpan Key.");
                return;
            }
            setHTML("photo-preview-box", "Membaca foto dengan Gemini…");
            var reader = new FileReader();
            reader.onload = function (ev) {
                var dataUrl = String(ev.target.result || "");
                var b64 = dataUrl.split(",")[1] || "";
                var mime = file.type || "image/jpeg";
                var modelName = state.aiDriveConfig.geminiModel || "gemini-2.5-flash";
                var prompt = "Baca foto laporan harian pabrik Korea '3공장 출하팀 일일 업무 보고'. " +
                    "Tabel kiri 출고 (keluar), tabel kanan 입고 (masuk), kolom kamar 1-6, baris produk 쿠팡500(청), 쿠팡350(청), 쿠팡500(백), 쿠팡350(백), 오아시스. " +
                    "Tabel bawah kiri: 야간 생산, 주간 생산, 냉동 출고, 냉장 재고, 전실재고 dengan kolom 청 dan 백. " +
                    "Jawab HANYA JSON valid tanpa markdown: {\"date\":\"YYYY-MM-DD\",\"outbound\":{\"1\":0,\"2\":0,\"3\":0,\"4\":0,\"5\":0,\"6\":0},\"inbound\":{\"1\":0,\"2\":0,\"3\":0,\"4\":0,\"5\":0,\"6\":0}," +
                    "\"outboundTotal\":0,\"inboundTotal\":0,\"nightProd\":{\"blue\":0,\"white\":0},\"dayProd\":{\"blue\":0,\"white\":0},\"coldOut\":{\"blue\":0,\"white\":0}," +
                    "\"centers\":{}} . outbound/inbound adalah jumlah semua baris produk per kamar. Sel kosong = 0. centers isi nama center dan total palet bila terisi.";
                fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(modelName) + ":generateContent", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "x-goog-api-key": state.aiDriveConfig.geminiApiKey },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: mime, data: b64 } }] }],
                        generationConfig: { maxOutputTokens: 2048, responseMimeType: "application/json" }
                    })
                }).then(function (r) { return r.json(); }).then(function (data) {
                    var parts = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
                    var txt = parts.filter(function (x) { return x && x.text && !x.thought; }).map(function (x) { return x.text; }).join("").trim();
                    var parsed = JSON.parse(txt.replace(/```json|```/g, "").trim());
                    photoPreview = parsed;
                    renderPhotoPreview(parsed);
                }).catch(function () {
                    setHTML("photo-preview-box", SVG_ALERT + " Gagal membaca foto. Periksa API key, koneksi, dan kejelasan foto, lalu coba lagi.");
                });
            };
            reader.readAsDataURL(file);
            inputEl.value = "";
        },

        applyPhotoImport: function () {
            if (!photoPreview) return;
            if (!isValidPhotoDate(photoPreview.date)) {
                toast("Tanggal terbaca tidak valid. Impor diblokir; foto ulang laporan.");
                return;
            }
            var limitDate = new Date(); limitDate.setDate(limitDate.getDate() + 1);
            if (photoPreview.date > getLocalTodayISO(limitDate)) {
                toast("Tanggal laporan lebih dari 1 hari di masa depan. Impor diblokir.");
                return;
            }
            var targetDate = photoPreview.date;
            var existingDay = state.days[targetDate];
            if (existingDay) {
                var hasManualInbound = ROOM_IDS.some(function (r) {
                    return (Number(existingDay.rooms && existingDay.rooms[r] && existingDay.rooms[r].inbound) || 0) > 0;
                });
                var sh0 = existingDay.shiftSheet || {};
                var hasManualProd = ["nightProd", "dayProd", "coldOut"].some(function (k) {
                    var pair = sh0[k] || {};
                    return (Number(pair.blue) || 0) > 0 || (Number(pair.white) || 0) > 0;
                });
                if ((hasManualInbound || hasManualProd) &&
                    !confirm("Tanggal " + targetDate + " sudah punya data 입고/produksi. Terapkan foto akan menimpa angka tersebut. Lanjutkan?")) {
                    toast("Impor foto dibatalkan, data lama dipertahankan.");
                    return;
                }
            }
            var dObj = getDay(targetDate);
            var storedInbound = {}, storedOutbound = {};
            ROOM_IDS.forEach(function (r) {
                var inQty = Math.max(0, Math.round(Number(photoPreview.inbound && photoPreview.inbound[r]) || 0));
                dObj.rooms[r].inbound = inQty;
                storedInbound[r] = inQty;
                storedOutbound[r] = Math.max(0, Math.round(Number(photoPreview.outbound && photoPreview.outbound[r]) || 0));
            });
            if (!dObj.shiftSheet) dObj.shiftSheet = createDefaultShiftSheet();
            var setPair = function (key, src) {
                dObj.shiftSheet[key].blue = String(Math.max(0, Math.round(Number(src && src.blue) || 0)));
                dObj.shiftSheet[key].white = String(Math.max(0, Math.round(Number(src && src.white) || 0)));
            };
            setPair("nightProd", photoPreview.nightProd);
            setPair("dayProd", photoPreview.dayProd);
            setPair("coldOut", photoPreview.coldOut);
            dObj.photoReport = {
                importedAt: new Date().toISOString(),
                inbound: storedInbound,
                outbound: storedOutbound,
                outboundTotal: Math.max(0, Math.round(Number(photoPreview.outboundTotal) || 0)),
                inboundTotal: Math.max(0, Math.round(Number(photoPreview.inboundTotal) || 0)),
                centers: (function () {
                    var src = (photoPreview.centers && typeof photoPreview.centers === "object" && !Array.isArray(photoPreview.centers)) ? photoPreview.centers : {};
                    var cleanCenters = {};
                    Object.keys(src).slice(0, 50).forEach(function (k) {
                        var name = String(k).slice(0, 60);
                        var val = src[k];
                        cleanCenters[name] = (typeof val === "number" && Number.isFinite(val))
                            ? Math.max(0, Math.round(val))
                            : String(val == null ? "" : val).slice(0, 60);
                    });
                    return cleanCenters;
                })()
            };
            if (targetDate !== state.date) changeDate(targetDate);
            saveState(); renderAll();
            showEl("photo-modal", false);
            toast("Foto laporan diterapkan ke " + targetDate + ": 입고 per kamar + produksi terisi.");
        },

        openKakaoModal: function (withExample) {
            setVal("kakao-target-date", state.date);
            if (withExample) {
                setVal("kakao-raw-text", [
                    "11월 20일 음성3공장 쿠팡 배차 정보 입니다",
                    "",
                    "3공장->인천15센터",
                    "인천85아4467",
                    "김준유",
                    "010-8893-8488",
                    "오전7시30분 상차",
                    "",
                    "3공장->인천15센터",
                    "경기91바9574",
                    "오민근",
                    "010-4195-7957",
                    "오전10시30분 상차",
                    "",
                    "음성3공장-곤지암",
                    "황철호",
                    "경기94아5856",
                    "010-6665-6263"
                ].join("\n"));
            }
            this.previewKakao();
            showEl("kakao-modal", true);
        },

        previewKakao: function () {
            var raw = (el("kakao-raw-text") && el("kakao-raw-text").value) || "";
            var manualDate = (el("kakao-target-date") && el("kakao-target-date").value) || state.date;
            var res = parseKakaoScheduleText(raw, manualDate);
            var targetDate = res.date || manualDate;
            if (el("kakao-target-date")) el("kakao-target-date").value = targetDate;

            var dObj = getDay(targetDate);
            var existingPool = dObj.pending.concat(dObj.completed);
            var seenInBatch = {};
            var dupCount = 0;

            res.items.forEach(function (item) {
                var sig = [item.schedTime, item.center, item.plate, item.driver].join("|");
                var alreadyInDay = existingPool.some(function (ex) {
                    return ex.plate === item.plate && ex.center === item.center && ex.schedTime === item.schedTime;
                });
                if (alreadyInDay || seenInBatch[sig]) {
                    dupCount += 1;
                } else {
                    seenInBatch[sig] = true;
                }
            });

            var uniqueItems = [];
            var seenSig2 = {};
            res.items.forEach(function (item) {
                var sig = [item.schedTime, item.center, item.plate, item.driver].join("|");
                var alreadyInDay = existingPool.some(function (ex) {
                    return ex.plate === item.plate && ex.center === item.center && ex.schedTime === item.schedTime;
                });
                if (!alreadyInDay && !seenSig2[sig]) {
                    seenSig2[sig] = true;
                    uniqueItems.push(item);
                }
            });
            kakaoPreview = { date: targetDate, items: uniqueItems, allItems: res.items };
            setText("kakao-preview-info", "Terdeteksi: " + uniqueItems.length + " Rit baru (" + dupCount + " duplikat disaring)");
            setText("btn-kakao-replace", "Ganti Semua Antrean (" + res.items.length + " Rit)");

            if (res.items.length === 0) {
                setHTML("kakao-precheck-box", "Tempel teks jadwal KakaoTalk di kolom atas (header rute seperti 3공장->... atau 음성3공장-...).");
            } else {
                var headList = res.items.slice(0, 6).map(function (it, i) {
                    return "<div class='truncate'>" + (i + 1) + ". <strong class='font-mono'>" + esc(it.schedTime) + "</strong> · " + esc(it.center) + " · <span class='font-mono'>" + esc(it.plate) + "</span> (" + esc(it.driver) + ")</div>";
                }).join("");
                var moreNote = res.items.length > 6
                    ? "<div class='text-[10px] text-slate-600 mt-1 font-bold'>Total: " + res.items.length + " Rit (" + (res.items.length * PALLETS_PER_RIT) + " P) · Tanggal: " + esc(targetDate) + "</div>"
                    : "<div class='text-[10px] text-slate-600 mt-1 font-bold'>Total: " + res.items.length + " Rit (" + (res.items.length * PALLETS_PER_RIT) + " P) · Tanggal: " + esc(targetDate) + "</div>";
                setHTML("kakao-precheck-box", headList + moreNote);
            }
        },

        applyKakaoImport: function (mode) {
            var sourceList = (mode === "replace" && kakaoPreview.allItems && kakaoPreview.allItems.length) ? kakaoPreview.allItems : kakaoPreview.items;
            if (!sourceList || sourceList.length === 0) { toast("Belum ada baris jadwal valid."); return; }
            var targetDate = kakaoPreview.date || state.date;
            var dObj = getDay(targetDate);
            if (mode === "replace") {
                dObj.pending = sourceList.slice();
            } else {
                kakaoPreview.items.forEach(function (it) {
                    var exists = dObj.pending.concat(dObj.completed).some(function (ex) {
                        return ex.plate === it.plate && ex.center === it.center && ex.schedTime === it.schedTime;
                    });
                    if (!exists) dObj.pending.push(it);
                });
            }
            state.date = targetDate; saveState(); this.closeModal("kakao-modal"); renderAll();
            toast("Jadwal KakaoTalk (" + kakaoPreview.items.length + " Rit) diterapkan ke " + targetDate + ".");
        },

        selectQuickTruck: function (id) {
            quickPendingId = id;
            var it = getDay(state.date).pending.find(function (p) { return p.id === id; });
            if (it) {
                if (hasValidSplit(it)) {
                    quickSplitMode = true;
                    setVal("q-split-room-a", it.roomSplits[0].room);
                    setVal("q-split-qty-a", it.roomSplits[0].pallets);
                    setVal("q-split-room-b", it.roomSplits[1].room);
                    setVal("q-split-qty-b", it.roomSplits[1].pallets);
                } else {
                    quickSplitMode = false;
                    quickPallets = Number(it.pallets) || 18;
                    if (it.room && it.room !== "unset") quickRoom = it.room;
                }
            }
            renderQuickConsole();
        },

        selectQuickRoom: function (r) { quickRoom = r; renderQuickConsole(); },
        selectQuickPallet: function (p) { quickPallets = Number(p) || 18; renderQuickConsole(); },
        stepQuickPallet: function (delta) { quickPallets = Math.max(1, Math.min(50, quickPallets + delta)); renderQuickConsole(); },
        onCustomPalletInput: function (val) { quickPallets = Math.max(1, Math.min(50, Number(val) || 1)); renderQuickConsole(); },

        runQuickLoad: function () {
            var dObj = getDay(state.date);
            var cmdInp = el("quick-cmd-input");
            var raw = cmdInp ? (cmdInp.value || "").trim() : "";
            var target = null;
            var room = quickRoom;
            var pallets = quickPallets;
            var splitArr = null;

            if (raw) {
                var parsedSplits = [];
                raw.split(/\s+/).forEach(function (tok) {
                    var low = tok.toLowerCase();
                    var spMatch = low.match(/^k?([1-6]|other|lainnya):(\d{1,2})p?$/);
                    if (/^\d{4}$/.test(tok) && !target) {
                        target = dObj.pending.find(function (p) { return (p.plate || "").slice(-4) === tok; });
                    } else if (spMatch) {
                        var sr = (spMatch[1] === "lainnya" || spMatch[1] === "other") ? "other" : spMatch[1];
                        parsedSplits.push({ room: sr, pallets: Math.max(1, Math.min(50, parseInt(spMatch[2], 10))) });
                    } else if (low === "lainnya" || low === "other") {
                        room = "other";
                    } else if (/^k?([1-6])(?:-\d)?$/.test(low)) {
                        room = low.match(/^k?([1-6])/)[1];
                    } else if (/^\d{1,2}p?$/.test(low)) {
                        pallets = Math.max(1, Math.min(50, parseInt(low, 10)));
                    }
                });
                if (parsedSplits.length >= 2) {
                    splitArr = parsedSplits.slice(0, 2);
                }
            }

            if (!target && quickPendingId) {
                target = dObj.pending.find(function (p) { return p.id === quickPendingId; });
            }
            if (!target) {
                toast("Pilih armada antrean atau ketik 4 digit plat.");
                return;
            }

            if (!splitArr && quickSplitMode) {
                var rA = el("q-split-room-a") ? el("q-split-room-a").value : "3";
                var qA = Math.max(1, Number(el("q-split-qty-a") ? el("q-split-qty-a").value : 3) || 1);
                var rB = el("q-split-room-b") ? el("q-split-room-b").value : "4";
                var qB = Math.max(1, Number(el("q-split-qty-b") ? el("q-split-qty-b").value : 3) || 1);
                splitArr = [{ room: rA, pallets: qA }, { room: rB, pallets: qB }];
            }

            var finalPallets = splitArr ? (splitArr[0].pallets + splitArr[1].pallets) : pallets;
            var finalRoom = splitArr ? splitArr[0].room : room;

            var snapQuick = snapshotState();
            dObj.pending = dObj.pending.filter(function (p) { return p.id !== target.id; });
            var completedRec = {
                id: uid("c-"),
                schedTime: target.schedTime,
                actualTime: nowHHMM(),
                center: target.center,
                plate: target.plate,
                driver: target.driver,
                phone: target.phone,
                room: finalRoom,
                pallets: finalPallets,
                sku: el("q-item-sku") ? el("q-item-sku").value : "쿠팡 350",
                grade: el("q-item-grade") ? el("q-item-grade").value : (target.grade || "백색 (Putih)"),
                loadType: el("q-load-type") ? el("q-load-type").value : "출고",
                issueTag: el("q-issue-tag") ? el("q-issue-tag").value : "Normal",
                issueRemark: el("q-issue-remark") ? el("q-issue-remark").value.trim() : "",
                rit: target.rit || "Rit 1",
                note: target.note || ""
            };
            if (splitArr) completedRec.roomSplits = splitArr;
            dObj.completed.unshift(completedRec);
            dObj.completed.sort(function (a, b) {
                var ta = parseClockMinutes(a.actualTime || a.schedTime);
                var tb = parseClockMinutes(b.actualTime || b.schedTime);
                if (ta !== null && tb !== null && ta !== tb) return tb - ta;
                return 0;
            });

            autoSyncColdOutFromCompleted(dObj);
            recordMutation("selesai-rit", "Selesai rit " + target.plate + " " + finalPallets + " P", snapQuick);
            if (cmdInp) cmdInp.value = "";
            if (el("q-issue-remark")) el("q-issue-remark").value = "";
            saveState();
            renderAll();
            toast(target.plate + " selesai muat " + finalPallets + " P (" + formatItemRoomSummary(completedRec) + ")");
        },

        setPendingRoom: function (id, val) {
            var it = getDay(state.date).pending.find(function (p) { return p.id === id; });
            if (it) { delete it.roomSplits; it.room = val; saveState(); renderAll(); }
        },

        setPendingPallets: function (id, val) {
            var it = getDay(state.date).pending.find(function (p) { return p.id === id; });
            if (it) { it.pallets = Math.max(1, Math.min(50, Number(val) || 18)); saveState(); renderHeaderAndWidgets(); renderAdvisor(); renderDispatchLists(); }
        },

        completePending: function (id) {
            var dObj = getDay(state.date);
            var it = dObj.pending.find(function (p) { return p.id === id; });
            if (!it) return;
            var isSplit = hasValidSplit(it);
            if (!isSplit && (!it.room || it.room === "unset")) {
                toast("Pilih lokasi kamar terlebih dahulu.");
                return;
            }
            var totP = getTotalItemPallets(it);
            var snapBefore = snapshotState();
            dObj.pending = dObj.pending.filter(function (p) { return p.id !== id; });
            var completedRec = {
                id: uid("c-"),
                schedTime: it.schedTime,
                actualTime: nowHHMM(),
                center: it.center,
                plate: it.plate,
                driver: it.driver,
                phone: it.phone,
                room: isSplit ? it.roomSplits[0].room : it.room,
                pallets: totP,
                sku: el("q-item-sku") ? el("q-item-sku").value : "쿠팡 350",
                grade: it.grade || (el("q-item-grade") ? el("q-item-grade").value : "백색 (Putih)"),
                loadType: el("q-load-type") ? el("q-load-type").value : "출고",
                issueTag: el("q-issue-tag") ? el("q-issue-tag").value : "Normal",
                issueRemark: el("q-issue-remark") ? el("q-issue-remark").value.trim() : "",
                rit: it.rit || "Rit 1",
                note: it.note || ""
            };
            if (isSplit) completedRec.roomSplits = JSON.parse(JSON.stringify(it.roomSplits));
            dObj.completed.unshift(completedRec);
            autoSyncColdOutFromCompleted(dObj);
            recordMutation("selesai-rit", "Selesai rit " + it.plate + " " + totP + " P", snapBefore);
            saveState();
            renderAll();
            toast(it.plate + " selesai muat (" + formatItemRoomSummary(completedRec) + ") & stok kamar terpotong.");
        },

        delayPending30: function (id) {
            var it = getDay(state.date).pending.find(function (p) { return p.id === id; });
            if (!it) return;
            var mins = parseClockMinutes(it.schedTime);
            if (mins === null) mins = parseClockMinutes(nowHHMM()) || 720;
            mins = (mins + 30) % 1440;
            it.schedTime = String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0");
            it.isDelayed = true;
            saveState(); renderAll();
            toast("Jadwal " + it.plate + " digeser ke " + it.schedTime);
        },

        cancelPending: function (id) {
            var dObj = getDay(state.date);
            var it = dObj.pending.find(function (p) { return p.id === id; });
            if (!it) return;
            dObj.pending = dObj.pending.filter(function (p) { return p.id !== id; });
            dObj.cancelled.unshift(it);
            saveState(); renderAll();
            toast("Jadwal " + it.plate + " dibatalkan.");
        },

        restoreCancelled: function (id) {
            var dObj = getDay(state.date);
            var it = dObj.cancelled.find(function (x) { return x.id === id; });
            if (!it) return;
            dObj.cancelled = dObj.cancelled.filter(function (x) { return x.id !== id; });
            dObj.pending.push(it);
            saveState(); renderAll();
            toast("Jadwal dipulihkan ke antrean.");
        },

        undoCompleted: function (id) {
            var dObj = getDay(state.date);
            var it = dObj.completed.find(function (c) { return c.id === id; });
            if (!it) return;
            dObj.completed = dObj.completed.filter(function (c) { return c.id !== id; });
            var pendRec = {
                id: uid("p-"),
                schedTime: it.schedTime,
                actualTime: "",
                center: it.center,
                plate: it.plate,
                driver: it.driver,
                phone: it.phone,
                room: it.room,
                pallets: getTotalItemPallets(it),
                grade: it.grade || "백색 (Putih)",
                rit: it.rit || "Rit 1",
                note: it.note || ""
            };
            if (hasValidSplit(it)) pendRec.roomSplits = JSON.parse(JSON.stringify(it.roomSplits));
            dObj.pending.unshift(pendRec);
            autoSyncColdOutFromCompleted(dObj);
            saveState();
            renderAll();
            toast("Muatan dibatalkan & stok kamar (" + formatItemRoomSummary(it) + ") dikembalikan.");
        },

        openAddRitModal: function () {
            addModalSplitMode = false;
            showEl("add-normal-room-box", true);
            showEl("add-split-room-box", false);
            var btnA = el("btn-add-split-toggle");
            if (btnA) btnA.textContent = "+ Pecah Kamar (Darurat)";
            if (el("add-center")) el("add-center").value = "";
            if (el("add-plate")) el("add-plate").value = "";
            if (el("add-driver")) el("add-driver").value = "";
            if (el("add-phone")) el("add-phone").value = "";
            setHTML("add-fleet-preset", '<option value="">-- Ketik Manual / Pilih Armada --</option>' +
                state.fleetMaster.map(function (fl) {
                    return '<option value="' + esc(fl.id) + '">' + esc(fl.plate + " · " + fl.driver + " (" + fl.center + ")") + '</option>';
                }).join(""));
            setText("add-opt-other", getOtherLabel()); setText("bulk-opt-other", getOtherLabel());
            if (el("add-pallets")) el("add-pallets").value = 18;
            showEl("add-rit-modal", true);
        },

        fillAddRitFromPreset: function (fid) {
            var fl = state.fleetMaster.find(function (f) { return f.id === fid; });
            if (!fl) return;
            setVal("add-plate", fl.plate); setVal("add-driver", fl.driver); setVal("add-phone", fl.phone || ""); setVal("add-center", fl.center);
        },

        saveAddRitModal: function () {
            var dObj = getDay(state.date);
            var center = (el("add-center") ? el("add-center").value.trim() : "") || "성남";
            var time = (el("add-time") ? el("add-time").value.trim() : "") || "Rutin";
            var plate = (el("add-plate") ? el("add-plate").value.trim() : "") || "차량미정";
            var driver = (el("add-driver") ? el("add-driver").value.trim() : "") || "-";
            var phone = el("add-phone") ? el("add-phone").value.trim() : "";
            var grade = el("add-grade") ? el("add-grade").value : "백색 (Putih)";

            var newItem = {
                id: uid("p-"),
                schedTime: time,
                actualTime: "",
                center: center,
                plate: plate,
                driver: driver,
                phone: phone,
                room: "3",
                pallets: 18,
                grade: grade,
                rit: "Rit " + (dObj.completed.length + dObj.pending.length + 1),
                note: "Manual"
            };

            if (addModalSplitMode) {
                var rA = el("add-split-room-a") ? el("add-split-room-a").value : "3";
                var qA = Math.max(1, Number(el("add-split-qty-a") ? el("add-split-qty-a").value : 3) || 1);
                var rB = el("add-split-room-b") ? el("add-split-room-b").value : "4";
                var qB = Math.max(1, Number(el("add-split-qty-b") ? el("add-split-qty-b").value : 3) || 1);
                newItem.room = rA;
                newItem.pallets = qA + qB;
                newItem.roomSplits = [{ room: rA, pallets: qA }, { room: rB, pallets: qB }];
            } else {
                newItem.room = el("add-room") ? el("add-room").value : "3";
                newItem.pallets = Math.max(1, Number(el("add-pallets") ? el("add-pallets").value : PALLETS_PER_RIT) || PALLETS_PER_RIT);
            }

            var snapAdd = snapshotState();
            dObj.pending.push(newItem);
            quickPendingId = newItem.id;
            recordMutation("tambah-rit", "Tambah rit " + plate + " " + getTotalItemPallets(newItem) + " P", snapAdd);
            saveState();
            this.closeModal("add-rit-modal");
            renderAll();
            toast("Rit " + plate + " (" + getTotalItemPallets(newItem) + " P · " + formatItemRoomSummary(newItem) + ") ditambahkan.");
        },

        openEditModal: function (listType, id) {
            var dObj = getDay(state.date);
            var arr = listType === "completed" ? dObj.completed : dObj.pending;
            var it = arr.find(function (x) { return x.id === id; });
            if (!it) return;
            setVal("edit-id", it.id);
            setVal("edit-list", listType);
            setVal("edit-center", it.center);
            setVal("edit-time", listType === "completed" ? (it.actualTime || it.schedTime) : it.schedTime);
            setVal("edit-plate", it.plate);
            setVal("edit-driver", it.driver);
            setVal("edit-phone", it.phone || "");
            setVal("edit-grade", formatGradeLabel(it.grade));
            setText("edit-opt-other", getOtherLabel());
            setVal("edit-note", it.note || "");

            if (hasValidSplit(it)) {
                editModalSplitMode = true;
                showEl("edit-normal-room-box", false);
                showEl("edit-split-room-box", true);
                var btnE = el("btn-edit-split-toggle");
                if (btnE) btnE.textContent = "Kembali 1 Kamar";
                setVal("edit-split-room-a", it.roomSplits[0].room);
                setVal("edit-split-qty-a", it.roomSplits[0].pallets);
                setVal("edit-split-room-b", it.roomSplits[1].room);
                setVal("edit-split-qty-b", it.roomSplits[1].pallets);
                this.refreshModalSplitTotal("edit");
            } else {
                editModalSplitMode = false;
                showEl("edit-normal-room-box", true);
                showEl("edit-split-room-box", false);
                var btnE2 = el("btn-edit-split-toggle");
                if (btnE2) btnE2.textContent = "+ Pecah Kamar (Darurat)";
                setVal("edit-room", it.room || "unset");
                setVal("edit-pallets", it.pallets || 18);
            }
            showEl("edit-modal", true);
        },

        saveEditModal: function () {
            var dObj = getDay(state.date);
            var id = el("edit-id") ? el("edit-id").value : "";
            var listType = el("edit-list") ? el("edit-list").value : "pending";
            var arr = listType === "completed" ? dObj.completed : dObj.pending;
            var it = arr.find(function (x) { return x.id === id; });
            if (!it) return;
            it.center = (el("edit-center") ? el("edit-center").value.trim() : "") || it.center;
            var tVal = el("edit-time") ? el("edit-time").value.trim() : "";
            if (listType === "completed") it.actualTime = tVal;
            else it.schedTime = tVal;
            it.plate = (el("edit-plate") ? el("edit-plate").value.trim() : "") || it.plate;
            it.driver = (el("edit-driver") ? el("edit-driver").value.trim() : "") || it.driver;
            it.phone = el("edit-phone") ? el("edit-phone").value.trim() : "";
            it.grade = el("edit-grade") ? el("edit-grade").value : (it.grade || "백색 (Putih)");
            it.note = el("edit-note") ? el("edit-note").value.trim() : "";

            if (editModalSplitMode) {
                var rA = el("edit-split-room-a") ? el("edit-split-room-a").value : "3";
                var qA = Math.max(1, Number(el("edit-split-qty-a") ? el("edit-split-qty-a").value : 3) || 1);
                var rB = el("edit-split-room-b") ? el("edit-split-room-b").value : "4";
                var qB = Math.max(1, Number(el("edit-split-qty-b") ? el("edit-split-qty-b").value : 3) || 1);
                it.room = rA;
                it.pallets = qA + qB;
                it.roomSplits = [{ room: rA, pallets: qA }, { room: rB, pallets: qB }];
            } else {
                delete it.roomSplits;
                it.room = el("edit-room") ? el("edit-room").value : it.room;
                it.pallets = Math.max(1, Number(el("edit-pallets") ? el("edit-pallets").value : 18) || 18);
            }

            if (listType === "completed") autoSyncColdOutFromCompleted(dObj);
            saveState();
            this.closeModal("edit-modal");
            renderAll();
            toast("Perubahan data armada disimpan.");
        },

        openKoreksiModal: function () {
            var dObj = getDay(state.date);
            setVal("kor-mode", "opname");
            setVal("kor-op-qty", 1);
            setVal("kor-tr-qty", 6);
            setVal("kor-rit-qty", 6);
            setVal("kor-col-qty", 6);
            setVal("kor-note", "");
            setText("kor-hist-date", state.date);

            if (dObj.completed.length === 0) {
                setHTML("kor-rit-select", '<option value="">-- Belum ada rit selesai hari ini --</option>');
            } else {
                setHTML("kor-rit-select", dObj.completed.map(function (c) {
                    return '<option value="' + esc(c.id) + '">' + esc((c.actualTime || c.schedTime) + " · " + c.center + " · " + c.plate + " (" + getTotalItemPallets(c) + " P / " + formatItemRoomSummary(c) + ")") + '</option>';
                }).join(""));
            }

            this.onKoreksiModeChange();
            this.renderKoreksiDailyHistory();
            showEl("koreksi-modal", true);
        },

        onKoreksiModeChange: function () {
            var m = el("kor-mode") ? el("kor-mode").value : "opname";
            showEl("kor-box-opname", m === "opname");
            showEl("kor-box-transfer", m === "transfer");
            showEl("kor-box-rit", m === "rit_revise");
            showEl("kor-box-color", m === "palette_color");
        },

        renderKoreksiDailyHistory: function () {
            var dObj = getDay(state.date);
            var korLogs = (dObj.stockLogs || []).filter(function (lg) {
                return lg.kind === "koreksi" || lg.kind === "opname";
            });
            if (korLogs.length === 0) {
                setHTML("kor-daily-history", '<div class="text-slate-400 italic">Belum ada riwayat koreksi stok hari ini.</div>');
            } else {
                setHTML("kor-daily-history", korLogs.map(function (lg) {
                    return '<div class="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">' +
                        '<span><strong class="font-mono text-slate-800">[' + esc(lg.time) + ']</strong> ' + esc(lg.label) + '</span>' +
                        '<button type="button" onclick="WMS.deleteStockLogInModal(\'' + esc(lg.id) + '\')" class="text-red-600 font-bold text-[10px] px-1.5 py-0.5 rounded bg-red-50">Hapus</button>' +
                    '</div>';
                }).join(""));
            }
        },

        deleteStockLogInModal: function (id) {
            this.deleteStockLog(id);
            this.renderKoreksiDailyHistory();
        },

        saveKoreksiModal: function () {
            var snapKor = snapshotState();
            var dObj = getDay(state.date);
            var mode = el("kor-mode") ? el("kor-mode").value : "opname";
            var note = el("kor-note") ? el("kor-note").value.trim() : "";
            var noteSuffix = note ? " · " + note : "";

            if (mode === "opname") {
                var rm = el("kor-op-room") ? el("kor-op-room").value : "3";
                var sign = el("kor-op-sign") ? el("kor-op-sign").value : "add";
                var qty = Math.max(1, Number(el("kor-op-qty") ? el("kor-op-qty").value : 1) || 1);
                var delta = sign === "add" ? qty : -qty;
                dObj.stockLogs.unshift({
                    id: uid("lg-"), time: nowHHMM(), kind: "koreksi", room: rm, delta: delta,
                    label: "[실사 조정] Kamar " + rm + " (" + (delta > 0 ? "+" : "") + delta + " P)" + noteSuffix
                });
                toast("Koreksi selisih Kamar " + rm + " (" + (delta > 0 ? "+" : "") + delta + " P) disimpan.");
            } else if (mode === "transfer") {
                var fromRm = el("kor-tr-from") ? el("kor-tr-from").value : "3";
                var toRm = el("kor-tr-to") ? el("kor-tr-to").value : "4";
                var tQty = Math.max(1, Number(el("kor-tr-qty") ? el("kor-tr-qty").value : 1) || 1);
                if (fromRm === toRm) { toast("Kamar asal dan kamar tujuan harus berbeda."); return; }
                var sumTr = calcSummary(dObj);
                var availFrom = sumTr.roomStats[fromRm] ? sumTr.roomStats[fromRm].closeP : 0;
                if (tQty > availFrom) {
                    toast("Peringatan: Stok Kamar " + fromRm + " hanya " + availFrom + " P (lebih kecil dari " + tQty + " P).");
                }
                dObj.stockLogs.unshift({
                    id: uid("lg-") + "-to", time: nowHHMM(), kind: "koreksi", room: toRm, delta: tQty,
                    label: "[오적재 이동] K" + fromRm + " → K" + toRm + " (+" + tQty + " P)" + noteSuffix
                });
                dObj.stockLogs.unshift({
                    id: uid("lg-") + "-from", time: nowHHMM(), kind: "koreksi", room: fromRm, delta: -tQty,
                    label: "[오적재 이동] K" + fromRm + " → K" + toRm + " (-" + tQty + " P)" + noteSuffix
                });
                toast("Pindah potongan " + tQty + " P dari K" + fromRm + " ke K" + toRm + " disimpan.");
            } else if (mode === "rit_revise") {
                var ritId = el("kor-rit-select") ? el("kor-rit-select").value : "";
                var act = el("kor-rit-action") ? el("kor-rit-action").value : "pull_all";
                var rQty = Math.max(1, Number(el("kor-rit-qty") ? el("kor-rit-qty").value : 6) || 6);
                var cItem = dObj.completed.find(function (c) { return c.id === ritId; });
                if (!cItem) { toast("Pilih rit selesai yang akan direvisi."); return; }
                var curTot = getTotalItemPallets(cItem);
                if (act === "pull_all" || rQty >= curTot) {
                    dObj.completed = dObj.completed.filter(function (c) { return c.id !== ritId; });
                    var pBack = {
                        id: uid("p-"), schedTime: cItem.schedTime, actualTime: "", center: cItem.center,
                        plate: cItem.plate, driver: cItem.driver, phone: cItem.phone, room: cItem.room,
                        pallets: curTot, grade: cItem.grade || "백색 (Putih)", rit: cItem.rit || "Rit 1", note: note || cItem.note || ""
                    };
                    if (hasValidSplit(cItem)) pBack.roomSplits = JSON.parse(JSON.stringify(cItem.roomSplits));
                    dObj.pending.unshift(pBack);
                    dObj.stockLogs.unshift({
                        id: uid("lg-"), time: nowHHMM(), kind: "koreksi", room: cItem.room, delta: 0,
                        label: "[출고 정정] Tarik rit " + cItem.plate + " (" + curTot + " P dikembalikan ke " + formatItemRoomSummary(cItem) + ")" + noteSuffix
                    });
                    toast("Rit " + cItem.plate + " ditarik ke antrean & stok kamar dikembalikan.");
                } else {
                    if (hasValidSplit(cItem)) {
                        var remReduce = rQty;
                        for (var si = cItem.roomSplits.length - 1; si >= 0 && remReduce > 0; si--) {
                            var takeOut = Math.min(cItem.roomSplits[si].pallets - 1, remReduce);
                            if (takeOut > 0) { cItem.roomSplits[si].pallets -= takeOut; remReduce -= takeOut; }
                        }
                        cItem.pallets = getTotalItemPallets(cItem);
                    } else {
                        cItem.pallets = curTot - rQty;
                    }
                    dObj.stockLogs.unshift({
                        id: uid("lg-"), time: nowHHMM(), kind: "koreksi", room: cItem.room, delta: 0,
                        label: "[출고 정정] Kurangi muatan " + cItem.plate + " -" + rQty + " P (sisa " + getTotalItemPallets(cItem) + " P)" + noteSuffix
                    });
                    toast("Muatan " + cItem.plate + " dikurangi " + rQty + " P.");
                }
                autoSyncColdOutFromCompleted(dObj);
            } else if (mode === "palette_color") {
                var rowKey = el("kor-col-row") ? el("kor-col-row").value : "coldOut";
                var dir = el("kor-col-dir") ? el("kor-col-dir").value : "white_to_blue";
                var cQty = Math.max(1, Number(el("kor-col-qty") ? el("kor-col-qty").value : 6) || 6);
                if (!dObj.shiftSheet[rowKey]) dObj.shiftSheet[rowKey] = { blue: 0, white: 0 };
                var curB = Number(dObj.shiftSheet[rowKey].blue) || 0;
                var curW = Number(dObj.shiftSheet[rowKey].white) || 0;
                if (dir === "white_to_blue") {
                    dObj.shiftSheet[rowKey].white = Math.max(0, curW - cQty);
                    dObj.shiftSheet[rowKey].blue = curB + cQty;
                } else {
                    dObj.shiftSheet[rowKey].blue = Math.max(0, curB - cQty);
                    dObj.shiftSheet[rowKey].white = curW + cQty;
                }
                var rowMeta = SHIFT_SHEET_ROWS.find(function (r) { return r.key === rowKey; });
                dObj.stockLogs.unshift({
                    id: uid("lg-"), time: nowHHMM(), kind: "koreksi", room: "1-6", delta: 0,
                    label: "[파레트 정정] " + (rowMeta ? rowMeta.kr : rowKey) + " (" + (dir === "white_to_blue" ? "백 → 청 " : "청 → 백 ") + cQty + " P)" + noteSuffix
                });
                toast("Koreksi warna palet 청/백 (" + cQty + " P) disimpan.");
            }

            recordMutation("koreksi-stok", "Koreksi stok (" + mode + ")", snapKor);
            saveState();
            this.renderKoreksiDailyHistory();
            renderAll();
        },

        deleteStockLog: function (id) {
            var dObj = getDay(state.date);
            var targetLog = (dObj.stockLogs || []).find(function (lg) { return lg.id === id; });
            if (targetLog && targetLog.kind === "ibgo" && targetLog.inboundByRoom) {
                ROOM_IDS.forEach(function (r) {
                    var deltaIn = Number(targetLog.inboundByRoom[r]) || 0;
                    if (deltaIn !== 0 && dObj.rooms[r]) {
                        dObj.rooms[r].inbound = Math.max(0, (Number(dObj.rooms[r].inbound) || 0) - deltaIn);
                    }
                });
            }
            dObj.stockLogs = (dObj.stockLogs || []).filter(function (lg) { return lg.id !== id; });
            saveState(); renderAll();
            toast("Riwayat mutasi dihapus.");
        },

        previewOpnameRow: function (r) {
            var sysP = calcSummary(getDay(state.date)).roomStats[r].closeP;
            var inp = el("op-phys-" + r);
            var physP = Math.max(0, Number(inp ? inp.value : sysP) || 0);
            var diff = physP - sysP;
            var cell = el("op-diff-" + r);
            if (cell) {
                cell.textContent = (diff > 0 ? "+" : "") + diff + " P";
                cell.className = "p-2 text-center font-mono font-extrabold " + (diff === 0 ? "text-emerald-600" : (diff > 0 ? "text-sky-600" : "text-red-600"));
            }
        },

        applySingleOpname: function (r) {
            var dObj = getDay(state.date);
            var sysP = calcSummary(dObj).roomStats[r].closeP;
            var inp = el("op-phys-" + r);
            var physP = Math.max(0, Number(inp ? inp.value : sysP) || 0);
            var diff = physP - sysP;
            if (diff === 0) { toast("Kamar " + r + " sudah sesuai (" + sysP + " P)."); return; }
            dObj.stockLogs.unshift({
                id: uid("lg-") + "-" + r, time: nowHHMM(), kind: "opname", room: r, delta: diff,
                label: "[실사 조정] Kamar " + r + ": Fisik " + physP + " P (" + (diff > 0 ? "+" : "") + diff + " P)"
            });
            saveState(); renderAll();
            toast("Opname Kamar " + r + " (" + (diff > 0 ? "+" : "") + diff + " P) diterapkan.");
        },

        applyAllOpname: function () {
            var dObj = getDay(state.date);
            var sum = calcSummary(dObj);
            var changed = 0;
            ROOM_IDS.forEach(function (r) {
                var sysP = sum.roomStats[r].closeP;
                var inp = el("op-phys-" + r);
                var physP = Math.max(0, Number(inp ? inp.value : sysP) || 0);
                var diff = physP - sysP;
                if (diff !== 0) {
                    changed += 1;
                    dObj.stockLogs.unshift({
                        id: uid("lg-") + "-" + r, time: nowHHMM(), kind: "opname", room: r, delta: diff,
                        label: "[실사 조정] Kamar " + r + ": Fisik " + physP + " P (" + (diff > 0 ? "+" : "") + diff + " P)"
                    });
                }
            });
            if (changed === 0) { toast("Semua kamar K1–K6 sudah sesuai."); return; }
            saveState(); renderAll();
            toast("Opname diterapkan pada " + changed + " kamar.");
        },

        refreshInboundPreview: refreshInboundPreview,
        addInboundQuick: function (r, delta) { var inp = el("in-val-" + r); if (inp) { inp.value = Math.max(0, (Number(inp.value) || 0) + delta); refreshInboundPreview(); } },
        setInboundZero: function (r) { var inp = el("in-val-" + r); if (inp) { inp.value = ""; refreshInboundPreview(); } },
        resetInboundInputs: function () { ROOM_IDS.forEach(function (r) { var inp = el("in-val-" + r); if (inp) inp.value = ""; }); refreshInboundPreview(); toast("Input 입고 direset."); },

        saveManualInbound: function () {
            var dObj = getDay(state.date);
            var addedTotal = 0, parts = [], addedByRoom = {};
            ROOM_IDS.forEach(function (r) {
                var inp = el("in-val-" + r);
                var v = Math.max(0, Number(inp ? inp.value : 0) || 0);
                if (v > 0) {
                    var prevIn = Number(dObj.rooms[r].inbound) || 0;
                    if (state.stokLangsungMode) {
                        dObj.rooms[r].inbound = prevIn + v;
                        addedByRoom[r] = v;
                    } else {
                        dObj.rooms[r].inbound = v;
                        addedByRoom[r] = v - prevIn;
                    }
                    addedTotal += v;
                    parts.push("K" + r + " " + v + " P");
                }
                if (inp) inp.value = "";
            });
            if (addedTotal <= 0) { toast("Isi jumlah palet masuk di salah satu kamar."); return; }
            var shiftLbl = el("in-shift-label") ? el("in-shift-label").value : "입고";
            var rem = el("in-remark-note") ? el("in-remark-note").value.trim() : "";
            dObj.stockLogs.unshift({
                id: uid("lg-"), time: nowHHMM(), kind: "ibgo", room: "1-6", delta: 0,
                inboundByRoom: addedByRoom,
                label: "입고 [" + shiftLbl + "] " + addedTotal + " P (" + parts.join(", ") + ")" + (rem ? " · " + rem : "")
            });
            if (el("in-remark-note")) el("in-remark-note").value = "";
            saveState(); renderAll();
            toast("입고 " + addedTotal + " P tersimpan (" + parts.join(", ") + ")");
        },

        editRoomField: function (r, field, val) {
            var dObj = getDay(state.date);
            dObj.rooms[r][field] = Math.max(0, Number(val) || 0);
            saveState();
            renderHeaderAndWidgets();
            renderAdvisor();
            renderQuickConsole();
            refreshInboundPreview();
            renderReportsTab();
        },

        setReportType: function (rtype) { reportTypeMode = rtype || "combined"; renderReportsTab(); },

        updateVerification: function () {
            var dObj = getDay(state.date);
            dObj.verification = {
                worker: el("ver-worker") ? el("ver-worker").value : "리즈키",
                supervisor: el("ver-supervisor") ? el("ver-supervisor").value : "과장님 / 이주용",
                status: el("ver-status") ? el("ver-status").value : "Draft",
                note: el("ver-note") ? el("ver-note").value : ""
            };
            saveState(); renderReportsTab();
        },

        saveTodayArchive: function () {
            var dObj = getDay(state.date);
            var sum = calcSummary(dObj);
            dObj.verification.status = "Terverifikasi / Tutup Hari";
            var snap = JSON.parse(JSON.stringify(dObj));
            var entry = {
                id: "arch-" + state.date, date: state.date, status: dObj.verification.status,
                opening: sum.totalOpening, inbound: sum.totalInbound, outbound: sum.totalAllOut, closing: sum.totalClosing,
                doneRit: dObj.completed.length, totalRit: dObj.completed.length + dObj.pending.length, snapshot: snap
            };
            var idx = state.archives.findIndex(function (a) { return a.date === state.date; });
            if (idx !== -1) {
                if (typeof window.confirm === "function" && !window.confirm("Arsip untuk " + state.date + " sudah ada. Timpa arsip lama?")) return;
                state.archives[idx] = entry;
            }
            else state.archives.unshift(entry);
            saveState(); renderAll();
            toast("Tutup Hari " + state.date + " terverifikasi (입고 + 출고 tersimpan).");
        },

        openArchiveDetail: function (id, viewMode) {
            var ar = state.archives.find(function (a) { return a.id === id; });
            if (!ar) return;
            archiveModalViewMode = viewMode || "combined";
            setVal("arch-modal-id", ar.id);
            setText("arch-modal-title", "Arsip " + ar.date);
            document.querySelectorAll(".arch-seg-btn").forEach(function (btn) {
                var active = btn.dataset.archview === archiveModalViewMode;
                btn.className = "arch-seg-btn py-1.5 rounded-xl text-[11px] font-bold " + (active ? "bg-white text-slate-900 shadow-xs" : "text-slate-600");
            });
            setText("arch-modal-preview", ar.snapshot ? buildReportText(ar.snapshot, archiveModalViewMode) : "");
            showEl("archive-detail-modal", true);
        },

        switchArchiveView: function (viewMode) { var idInp = el("arch-modal-id"); this.openArchiveDetail(idInp ? idInp.value : "", viewMode); },
        copyArchiveModalText: function () { var prev = el("arch-modal-preview"); copyText(prev ? prev.textContent : "", "Dokumen arsip disalin."); },
        loadArchiveFromModal: function () { var idInp = el("arch-modal-id"); this.closeModal("archive-detail-modal"); this.loadArchive(idInp ? idInp.value : ""); },

        loadArchive: function (id) {
            var ar = state.archives.find(function (a) { return a.id === id; });
            if (!ar || !ar.snapshot) return;
            state.date = ar.date;
            state.days[ar.date] = JSON.parse(JSON.stringify(ar.snapshot));
            saveState(); renderAll();
            toast("Arsip " + ar.date + " dimuat ke editor.");
        },

        deleteArchive: function (id) {
            if (typeof window.confirm === "function" && !window.confirm("Hapus arsip laporan ini?")) return;
            state.archives = state.archives.filter(function (a) { return a.id !== id; });
            saveState(); renderReportsTab();
        },

        copyReport: function (mode) {
            var m = mode || reportTypeMode || "combined";
            copyText(buildReportText(getDay(state.date), m), "Laporan disalin.");
        },

        exportHTML: function () {
            var perSel = el("export-period");
            var period = perSel ? perSel.value : "daily";
            var daysList = collectPeriodDays(period);
            var mode = reportTypeMode || "combined";
            var rawOther = getOtherLabel();
            var lblOtherKr = (!rawOther || rawOther === "Lainnya") ? "기타" : rawOther;

            var formatRoomKr = function (r) {
                if (!r || r === "unset") return "미배정";
                if (r === "other") return lblOtherKr;
                return r + "번 창고";
            };
            var formatGradeKr = function (g) { return (g && g.indexOf("청") !== -1) ? "청색" : "백색"; };

            var docTitleKr = mode === "culgo" ? "출고 및 배차 실적 보고서" : (mode === "ibgo" ? "생산 입고 및 재고 현황 보고서" : "일일 입·출고 및 배차 종합 보고서");
            var periodLabelKr = period === "weekly" ? "주간 보고 (7일)" : (period === "monthly" ? "월간 보고" : "일일 보고");

            var daySectionsHtml = daysList.map(function (dayItem) {
                var sum = calcSummary(dayItem);
                var v = dayItem.verification || {};
                var sh = dayItem.shiftSheet || createDefaultShiftSheet();
                var p = (dayItem.date || getOperationalToday()).split("-").map(Number);
                var dtObj = new Date(p[0] || 2026, (p[1] || 11) - 1, p[2] || 20);
                var dowIdx = isNaN(dtObj.getDay()) ? 5 : dtObj.getDay();
                var dayLabelKr = DAY_KR[dowIdx] + "요일";
                var doneRit = dayItem.completed.length;
                var totalRit = dayItem.completed.length + dayItem.pending.length;
                var isVerified = (v.status || "").indexOf("Terverifikasi") !== -1;

                var shiftSheetRowsHtml = SHIFT_SHEET_ROWS.map(function (rw) {
                    var cell = sh[rw.key] || { blue: "", white: "" };
                    var bVal = cell.blue !== "" && cell.blue !== null ? Number(cell.blue) : 0;
                    var wVal = cell.white !== "" && cell.white !== null ? Number(cell.white) : 0;
                    var rowStyle = rw.highlight ? " style='background:#fff1f2;'" : "";
                    return "<tr" + rowStyle + "><td style='font-weight:800;" + (rw.highlight ? "color:#be123c;" : "") + "'>" + esc(rw.kr) + "</td><td class='num' style='color:#1d4ed8;font-weight:700;'>" + bVal + " P</td><td class='num' style='font-weight:700;'>" + wVal + " P</td><td class='num strong'>" + (bVal + wVal) + " P</td></tr>";
                }).join("");

                var matrixRowsHtml = ROOM_IDS.map(function (r) {
                    var st = sum.roomStats[r];
                    var hl = (r === "3" || r === "4") ? " style='background:#f0f9ff;'" : "";
                    return "<tr" + hl + "><td style='font-weight:700;'>" + r + "번 창고 (K" + r + ")</td><td class='num'>" + st.openP + " P</td><td class='num pos'>" + st.inP + " P</td><td class='num neg'>" + st.outP + " P</td><td class='num'>" + st.adjP + " P</td><td class='num strong'>" + st.closeP + " P</td></tr>";
                }).join("");

                var ibLogs = (dayItem.stockLogs || []).filter(function (lg) {
                    return lg.kind === "ibgo" || lg.kind === "koreksi" || lg.kind === "opname" || (lg.label || "").indexOf("입고") !== -1;
                });
                var ibRowsHtml = ibLogs.length === 0
                    ? "<tr><td colspan='5' style='text-align:center;color:#64748b;padding:10px;'>당일 입고 및 재고 조정 내역이 없습니다.</td></tr>"
                    : ibLogs.map(function (lg, idx) {
                        var kindLabelKr = lg.kind === "ibgo" ? "생산 입고" : (lg.kind === "opname" ? "재고 실사 조정" : "재고 정정 내역");
                        var roomTxtKr = lg.room === "1-6" ? "전 창고 (1~6번)" : formatRoomKr(lg.room);
                        var cleanDetailKr = String(lg.label || "").replace(/Kamar\s*(\d)/g, "$1번 창고");
                        return "<tr><td class='center'>" + (idx + 1) + "</td><td class='mono center'>" + esc(lg.time) + "</td><td style='font-weight:700;'>" + esc(kindLabelKr) + "</td><td class='center'>" + esc(roomTxtKr) + "</td><td>" + esc(cleanDetailKr) + "</td></tr>";
                    }).join("");

                var culgoRowsHtml = dayItem.completed.length === 0
                    ? "<tr><td colspan='8' style='text-align:center;color:#64748b;padding:10px;'>당일 출고 완료 내역이 없습니다.</td></tr>"
                    : dayItem.completed.map(function (c, idx) {
                        var totP = getTotalItemPallets(c);
                        var rmKr = formatItemRoomSummaryKr(c, lblOtherKr);
                        var lType = (c.loadType && c.loadType !== "출고") ? " · " + c.loadType : "";
                        var remarkTxtKr = hasValidSplit(c) ? "긴급 분할출고" : "정상 출고";
                        var driverInfo = esc(c.driver || "-") + (c.phone ? " (" + esc(c.phone) + ")" : "");
                        return "<tr><td class='center'>" + (idx + 1) + "</td><td class='mono center'>" + esc(c.actualTime || c.schedTime) + "</td><td style='font-weight:700;'>" + esc(c.center) + "</td><td class='nowrap'><span class='mono' style='font-weight:700;'>" + esc(c.plate) + "</span> · " + driverInfo + "</td><td class='center'>" + esc(rmKr) + "</td><td>" + esc(c.sku || "쿠팡 350") + " · <strong>" + esc(formatGradeKr(c.grade)) + "</strong>" + esc(lType) + "</td><td class='num strong'>" + esc(totP) + " P</td><td>" + esc(remarkTxtKr) + "</td></tr>";
                    }).join("");

                return "<div class='day-block'>" +
                    "<div class='meta-bar'><div><strong>작업일자:</strong> <span class='mono'>" + esc(dayItem.date) + "</span> (" + esc(dayLabelKr) + ") · <strong>배차진행:</strong> " + doneRit + " / " + totalRit + "회전 (1회전 = 18 P)</div><div><span class='status-pill " + (isVerified ? "verified" : "draft") + "'>" + (isVerified ? "확인완료" : "작성중") + "</span></div></div>" +
                    "<div class='kpi-grid'>" +
                        "<div class='kpi-card'><div class='kpi-lbl'>기초재고</div><div class='kpi-val'>" + sum.totalOpening + " P</div><div class='kpi-sub'>3번 창고: " + sum.roomStats["3"].openP + " P · 4번 창고: " + sum.roomStats["4"].openP + " P</div></div>" +
                        "<div class='kpi-card'><div class='kpi-lbl'>생산입고</div><div class='kpi-val pos'>" + sum.totalInbound + " P</div><div class='kpi-sub'>1번~6번 냉동창고 합계</div></div>" +
                        "<div class='kpi-card'><div class='kpi-lbl'>출고실적</div><div class='kpi-val neg'>" + sum.totalAllOut + " P</div><div class='kpi-sub'>K3: " + sum.roomStats["3"].outP + " P · K4: " + sum.roomStats["4"].outP + " P · " + esc(lblOtherKr) + ": " + (sum.roomStats["1"].outP + sum.roomStats["2"].outP + sum.roomStats["5"].outP + sum.roomStats["6"].outP + sum.otherOut) + " P</div></div>" +
                        "<div class='kpi-card dark'><div class='kpi-lbl'>현재고 (잔여재고)</div><div class='kpi-val'>" + sum.totalClosing + " P</div><div class='kpi-sub'>3번 창고: " + sum.roomStats["3"].closeP + " P · 4번 창고: " + sum.roomStats["4"].closeP + " P</div></div>" +
                    "</div>" +
                    "<div class='two-col-tables'>" +
                        "<div><div class='section-title' style='margin-top:0;'>1. 생산 및 재고 일일 집계표 (청 / 백)</div><table><thead><tr><th>구분</th><th class='num' style='background:#1d4ed8;width:76px;'>청 (P)</th><th class='num' style='width:76px;'>백 (P)</th><th class='num' style='width:80px;'>합계 (P)</th></tr></thead><tbody>" + shiftSheetRowsHtml + "</tbody></table></div>" +
                        "<div><div class='section-title' style='margin-top:0;'>2. 냉동창고별 재고 현황 (1~6번 창고)</div><table><thead><tr><th>창고 구분</th><th class='num'>기초재고</th><th class='num'>입고</th><th class='num'>출고</th><th class='num'>조정</th><th class='num'>현재고</th></tr></thead><tbody>" + matrixRowsHtml + "<tr class='total-row'><td>합계 (1~6번 창고)</td><td class='num'>" + sum.totalOpening + " P</td><td class='num pos'>" + sum.totalInbound + " P</td><td class='num neg'>" + sum.totalP3Out + " P</td><td class='num'>" + sum.totalAdjSum + " P</td><td class='num strong'>" + sum.totalClosing + " P</td></tr></tbody></table></div>" +
                    "</div>" +
                    ((mode === "combined" || mode === "ibgo") ? ("<div class='section-title'>3. 생산 입고 및 재고 정정 내역</div><table><thead><tr><th class='center' style='width:38px;'>번호</th><th class='center' style='width:72px;'>시간</th><th style='width:130px;'>구분</th><th class='center' style='width:110px;'>대상 창고</th><th>상세 내역 및 비고</th></tr></thead><tbody>" + ibRowsHtml + "</tbody></table>") : "") +
                    ((mode === "combined" || mode === "culgo") ? ("<div class='section-title'>" + (mode === "culgo" ? "3" : "4") + ". 출고 및 배차 완료 실적</div><table><thead><tr><th class='center' style='width:38px;'>번호</th><th class='center' style='width:68px;'>출고시간</th><th style='width:130px;'>도착지 · 센터</th><th>차량번호 · 기사명 · 연락처</th><th class='center' style='width:115px;'>출고창고</th><th style='width:130px;'>품목 · 파레트 색상</th><th class='num' style='width:68px;'>수량</th><th style='width:105px;'>비고</th></tr></thead><tbody>" + culgoRowsHtml + "</tbody></table>") : "") +
                    "<div class='verify-box'><div class='verify-note'><strong>확인 메모:</strong> " + esc(v.note || "특이사항 없음 (실물 재고 및 배차 실적 이상 무)") + "</div><div class='sign-grid'><div class='sign-card'><div class='sign-role'>담당자</div><div class='sign-name'>" + esc(v.worker || "리즈키") + "</div><div class='sign-line'>서명: ________________________</div></div><div class='sign-card'><div class='sign-role'>관리자 · 과장님</div><div class='sign-name'>" + esc(v.supervisor || "과장님 / 이주용") + "</div><div class='sign-line'>서명: ________________________</div></div></div></div>" +
                "</div>";
            }).join("");

            var html = "<!DOCTYPE html><html lang='ko'><head><meta charset='UTF-8'><meta name='viewport' content='width=device-width,initial-scale=1.0'>" +
                "<title>(주) 아이스푸드앤바인 · " + esc(docTitleKr) + " (" + esc(state.date) + ")</title>" +
                "<style>" +
                "@page { size: A4 landscape; margin: 10mm; }" +
                "* { box-sizing: border-box; }" +
                "html, body { margin: 0; padding: 0; background: #e2e8f0; color: #0f172a; font-family: 'Malgun Gothic', 'Apple SD Gothic Neo', 'Pretendard', Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }" +
                ".sheet { width: 100%; max-width: 1120px; margin: 14px auto; background: #ffffff; padding: 20px 24px; border-radius: 12px; box-shadow: 0 10px 30px rgba(15,23,42,0.12); }" +
                ".print-toolbar { width: 100%; max-width: 1120px; margin: 12px auto 0; display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 0 4px; }" +
                ".btn-print { background: #0f172a; color: #ffffff; border: none; border-radius: 10px; padding: 8px 16px; font-size: 12px; font-weight: 700; cursor: pointer; }" +
                ".doc-header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 2.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 10px; }" +
                ".co-badge { display: inline-block; background: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: 999px; margin-bottom: 4px; }" +
                ".co-name { font-size: 18px; font-weight: 900; color: #0f172a; margin: 0; }" +
                ".co-sub { font-size: 11.5px; font-weight: 700; color: #475569; margin: 2px 0 0; }" +
                ".doc-title-box { text-align: right; }" +
                ".doc-title-kr { font-size: 16px; font-weight: 900; color: #0f172a; margin: 0; }" +
                ".doc-period { font-size: 11px; color: #475569; margin-top: 4px; font-weight: 700; }" +
                ".meta-bar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 7px 12px; font-size: 11.5px; margin-bottom: 10px; }" +
                ".status-pill { font-size: 10.5px; font-weight: 800; padding: 2px 10px; border-radius: 999px; }" +
                ".status-pill.verified { background: #dcfce7; color: #166534; border: 1px solid #86efac; }" +
                ".status-pill.draft { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }" +
                ".kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 10px; }" +
                ".kpi-card { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 11px; }" +
                ".kpi-card.dark { background: #0f172a; color: #ffffff; border-color: #0f172a; }" +
                ".kpi-lbl { font-size: 10px; font-weight: 800; color: #64748b; } .kpi-card.dark .kpi-lbl { color: #94a3b8; }" +
                ".kpi-val { font-family: 'Consolas', monospace; font-size: 16px; font-weight: 900; margin: 2px 0; }" +
                ".kpi-val.pos { color: #0284c7; } .kpi-val.neg { color: #d97706; }" +
                ".kpi-sub { font-size: 10px; color: #64748b; font-weight: 600; } .kpi-card.dark .kpi-sub { color: #7dd3fc; }" +
                ".two-col-tables { display: grid; grid-template-columns: 1fr 1.35fr; gap: 12px; align-items: start; margin-bottom: 8px; }" +
                ".section-title { font-size: 11.5px; font-weight: 900; color: #0f172a; background: #f1f5f9; border-left: 4px solid #0284c7; padding: 5px 9px; margin: 10px 0 5px; border-radius: 0 6px 6px 0; }" +
                "table { width: 100%; border-collapse: collapse; font-size: 10.5px; margin-bottom: 8px; }" +
                "th { background: #0f172a; color: #ffffff; font-weight: 700; text-align: left; padding: 5.5px 7px; border: 1px solid #0f172a; white-space: nowrap; }" +
                "td { padding: 5px 7px; border: 1px solid #cbd5e1; color: #0f172a; vertical-align: middle; }" +
                "tr:nth-child(even) td { background: #f8fafc; }" +
                "tr.total-row td { background: #e2e8f0 !important; font-weight: 900; border-top: 2px solid #0f172a; }" +
                ".num { text-align: right; font-family: 'Consolas', monospace; white-space: nowrap; }" +
                ".center { text-align: center; white-space: nowrap; } .nowrap { white-space: nowrap; } .mono { font-family: 'Consolas', monospace; }" +
                ".pos { color: #0369a1; font-weight: 700; } .neg { color: #b45309; font-weight: 700; } .strong { font-weight: 900; }" +
                ".verify-box { margin-top: 10px; background: #ffffff; border: 1.5px solid #94a3b8; border-radius: 8px; padding: 10px; page-break-inside: avoid; }" +
                ".verify-note { font-size: 10.5px; color: #1e293b; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 9px; margin-bottom: 8px; }" +
                ".sign-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; width: 100%; }" +
                ".sign-card { min-width: 0; background: #ffffff; border: 1px dashed #64748b; border-radius: 7px; padding: 8px 12px; }" +
                ".sign-role { font-size: 10px; font-weight: 800; color: #475569; } .sign-name { font-size: 13px; font-weight: 900; margin: 3px 0 10px; } .sign-line { font-size: 10.5px; color: #334155; font-weight: 600; }" +
                ".doc-footer { margin-top: 10px; padding-top: 6px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 9.5px; color: #64748b; }" +
                "@media print { body { background: #ffffff; } .print-toolbar { display: none !important; } .sheet { box-shadow: none; margin: 0; padding: 0; max-width: 100%; } }" +
                "</style></head><body>" +
                "<div class='print-toolbar'><span style='font-size:11.5px;font-weight:700;color:#334155;'>(주) 아이스푸드앤바인 · 출고팀 · 음성3공장 공식 보고서 (가로 인쇄 / A4 Landscape)</span><button type='button' class='btn-print' onclick='window.print()'>인쇄 / PDF 저장</button></div>" +
                "<div class='sheet'><div class='doc-header'><div><span class='co-badge'>COLD-CHAIN WMS · 1회전 = 18파레트</span><h1 class='co-name'>(주) 아이스푸드앤바인</h1><p class='co-sub'>출고팀 · 음성3공장</p></div><div class='doc-title-box'><h2 class='doc-title-kr'>" + esc(docTitleKr) + "</h2><div class='doc-period'>" + esc(periodLabelKr) + " · 출력일시: " + esc(state.date) + " " + esc(nowHHMM()) + "</div></div></div>" + daySectionsHtml + "<div class='doc-footer'><span>(주) 아이스푸드앤바인 · 출고팀 · 음성3공장</span><span>문서구분: " + esc(mode.toUpperCase()) + " · 한국어 전용 공식 보고서</span></div></div></body></html>";

            downloadFile("IceFoodEnVine_" + mode.toUpperCase() + "_" + period + "_" + state.date + ".html", html, "text/html;charset=utf-8");
            toast("Laporan PDF/HTML bahasa Korea (Landskap) berhasil diunduh.");
        },

        exportCSV: function () {
            var perSel = el("export-period");
            var daysList = collectPeriodDays(perSel ? perSel.value : "daily");
            var csvCell = function (val) {
                var s = String(val == null ? "" : val);
                if (/^[=+\-@]/.test(s)) s = "'" + s;
                if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
                return s;
            };
            var lines = ["Tanggal,Jenis,Jam,Center,Plat,Supir,Telepon,Kamar,Palet,SKU,Tipe"];
            daysList.forEach(function (dItem) {
                dItem.completed.forEach(function (c) {
                    lines.push([
                        dItem.date, "CULGO", c.actualTime || c.schedTime, c.center,
                        c.plate, c.driver, c.phone || "-", formatItemRoomSummary(c),
                        getTotalItemPallets(c), c.sku || "쿠팡 350", formatGradeLabel(c.grade)
                    ].map(csvCell).join(","));
                });
            });
            downloadFile("IceFoodEnVine_" + reportTypeMode.toUpperCase() + "_" + state.date + ".csv", lines.join("\r\n"), "text/csv;charset=utf-8");
            toast("File CSV diunduh.");
        },

        addMasterFleet: function () {
            var plate = el("mf-plate") ? el("mf-plate").value.trim() : "";
            if (!plate) { toast("Isi nomor plat armada terlebih dahulu."); return; }
            state.fleetMaster.unshift({
                id: uid("f-"), plate: plate,
                driver: (el("mf-driver") && el("mf-driver").value.trim()) || "-",
                phone: (el("mf-phone") && el("mf-phone").value.trim()) || "",
                center: (el("mf-center") && el("mf-center").value.trim()) || "성남"
            });
            if (el("mf-plate")) el("mf-plate").value = "";
            if (el("mf-driver")) el("mf-driver").value = "";
            if (el("mf-phone")) el("mf-phone").value = "";
            if (el("mf-center")) el("mf-center").value = "";
            saveState(); renderMasterTab();
            toast("Armada " + plate + " disimpan ke Master.");
        },

        deleteMasterFleet: function (id) { state.fleetMaster = state.fleetMaster.filter(function (f) { return f.id !== id; }); saveState(); renderMasterTab(); },

        syncCarryoverNextDay: function () {
            var sum = calcSummary(getDay(state.date));
            var p = state.date.split("-").map(Number);
            var dt = new Date(p[0], (p[1] || 1) - 1, (p[2] || 1) + 1);
            var nextStr = dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
            var nextDay = getDay(nextStr);
            ROOM_IDS.forEach(function (r) { nextDay.rooms[r].opening = Math.max(0, sum.roomStats[r].closeP); });
            saveState();
            toast("Stock Awal " + nextStr + " diperbarui (" + sum.totalClosing + " P).");
        },

        saveOtherLabel: function () {
            var inp = el("master-other-label");
            state.otherLabel = ((inp ? inp.value : "") || "").trim() || "Lainnya";
            saveState(); renderAll();
            toast("Label disimpan: " + getOtherLabel());
        },

        restoreBaseline19: function () {
            if (typeof window.confirm === "function" && !window.confirm("Reset seluruh data ke baseline operasional?")) return;
            try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) {}
            state = createBaselineState();
            quickRoom = "3"; quickPallets = 18; quickSplitMode = false; quickPendingId = "";
            saveState(); renderAll();
            toast("Baseline operasional dipulihkan.");
        },

        exportFullBackup: function () {
            var safeCopy = JSON.parse(JSON.stringify(state));
            if (safeCopy.aiDriveConfig) {
                safeCopy.aiDriveConfig.geminiApiKey = "";
            }
            downloadFile("IceFoodEnVine_SafeBackup_" + state.date + ".json", JSON.stringify(safeCopy, null, 2), "application/json");
            toast("Backup JSON aman diunduh (API Key dibersihkan).");
        },

        importFullBackup: function (inputEl) {
            if (!inputEl.files || !inputEl.files[0]) return;
            var reader = new FileReader();
            reader.onload = function (ev) {
                try {
                    var obj = JSON.parse(ev.target.result);
                    var validDateKey = function (k) {
                        if (!/^\d{4}-\d{2}-\d{2}$/.test(k || "")) return false;
                        var pp = k.split("-").map(Number);
                        var dd = new Date(pp[0], pp[1] - 1, pp[2]);
                        return dd.getFullYear() === pp[0] && dd.getMonth() === pp[1] - 1 && dd.getDate() === pp[2];
                    };
                    var numOk = function (v) { return v == null || v === "" || Number.isFinite(Number(v)); };
                    var palletOk = function (v) {
                        if (v == null || v === "") return true;
                        var n = Number(v);
                        return Number.isFinite(n) && Number.isInteger(n) && n >= 0 && n <= 10000;
                    };
                    var validItem = function (it) {
                        if (!it || typeof it !== "object" || Array.isArray(it)) return false;
                        if (!palletOk(it.pallets)) return false;
                        if (it.roomSplits != null) {
                            if (!Array.isArray(it.roomSplits) || it.roomSplits.length > 12) return false;
                            var splitsOk = it.roomSplits.every(function (sp) {
                                return sp && typeof sp === "object" && !Array.isArray(sp) && palletOk(sp.pallets) &&
                                    (sp.room == null || typeof sp.room === "string" || typeof sp.room === "number");
                            });
                            if (!splitsOk) return false;
                        }
                        return true;
                    };
                    var validItemList = function (arr) { return arr == null || (Array.isArray(arr) && arr.every(validItem)); };
                    var validDay = function (d) {
                        if (!d || typeof d !== "object" || !d.rooms || typeof d.rooms !== "object") return false;
                        if (!Array.isArray(d.pending) || !Array.isArray(d.completed)) return false;
                        if (d.cancelled != null && !Array.isArray(d.cancelled)) return false;
                        if (d.stockLogs != null && !Array.isArray(d.stockLogs)) return false;
                        var roomsOk = ROOM_IDS.every(function (r) {
                            var rm = d.rooms[r];
                            return rm == null || (typeof rm === "object" && numOk(rm.opening) && numOk(rm.inbound));
                        });
                        if (!roomsOk) return false;
                        if (!validItemList(d.pending) || !validItemList(d.completed) || !validItemList(d.cancelled)) return false;
                        if (d.shiftSheet != null) {
                            if (typeof d.shiftSheet !== "object") return false;
                            var sheetOk = ["nightProd", "dayProd", "coldOut", "chillerStock", "anteroomStock"].every(function (key) {
                                var pair = d.shiftSheet[key];
                                return pair == null || (typeof pair === "object" && numOk(pair.blue) && numOk(pair.white));
                            });
                            if (!sheetOk) return false;
                        }
                        return true;
                    };
                    var dayKeys = (obj && obj.days && typeof obj.days === "object" && !Array.isArray(obj.days))
                        ? Object.keys(obj.days) : [];
                    var looksValid = obj && typeof obj === "object" && validDateKey(obj.date) &&
                        dayKeys.length > 0 &&
                        dayKeys.every(function (k) { return validDateKey(k) && validDay(obj.days[k]); });
                    if (looksValid) {
                        var def = createBaselineState();
                        if (!Array.isArray(obj.fleetMaster)) obj.fleetMaster = def.fleetMaster;
                        if (!Array.isArray(obj.archives)) obj.archives = [];
                        obj.facilityConfig = Object.assign({}, def.facilityConfig, obj.facilityConfig || {});
                        obj.aiDriveConfig = Object.assign({}, def.aiDriveConfig, obj.aiDriveConfig || {});
                        var currentKey = state.aiDriveConfig && state.aiDriveConfig.geminiApiKey;
                        var prevState = state;
                        state = migrateState(obj);
                        if (currentKey && state.aiDriveConfig && !state.aiDriveConfig.geminiApiKey) state.aiDriveConfig.geminiApiKey = currentKey;
                        try {
                            renderAll();
                        } catch (renderErr) {
                            state = prevState; renderAll();
                            toast("Backup ditolak: struktur data rusak, data lama dipertahankan.");
                            return;
                        }
                        saveState();
                        toast("Backup berhasil dipulihkan.");
                    } else toast("Format file backup tidak sesuai, data lama dipertahankan.");
                } catch (e) { toast("Gagal membaca file JSON."); }
            };
            reader.readAsText(inputEl.files[0]);
            inputEl.value = "";
        }
    };

    document.addEventListener("input", function (ev) {
        var inp = ev.target;
        if (!inp || inp.tagName !== "INPUT" || inp.type !== "number") return;
        if (inp.hasAttribute("min") && Number(inp.getAttribute("min")) >= 0 && inp.value !== "") {
            var numVal = Number(inp.value);
            if (!Number.isFinite(numVal) || numVal < 0) {
                inp.value = 0;
            }
        }
    }, true);

    /* 120Hz ProMotion Specular Touch Ripple on Buttons & Interactive Cards */
    document.addEventListener("pointerdown", function (ev) {
        var target = ev.target && ev.target.closest ? ev.target.closest("button, a, .kpi-uniform, .lg-card, .lg-card-tint, .lg-dark-card") : null;
        if (!target) return;
        var cs = window.getComputedStyle(target);
        if (cs.position === "static") target.style.position = "relative";
        if (cs.overflow === "visible") target.style.overflow = "hidden";
        var rect = target.getBoundingClientRect();
        var rip = document.createElement("span");
        rip.className = "ios-touch-ripple";
        rip.style.left = (ev.clientX - rect.left) + "px";
        rip.style.top = (ev.clientY - rect.top) + "px";
        target.appendChild(rip);
        setTimeout(function () {
            if (rip && rip.parentNode) rip.parentNode.removeChild(rip);
        }, 460);
    }, { passive: true });


    /* PWA Install Prompt, Inline Blob Manifest Fallback & Fullscreen Controller */
    var deferredPwaPrompt = null;
    (function setupPwaAndFullscreen() {
        try {
            var isApkWebView = /ColdWMSApp/i.test(navigator.userAgent || "") ||
                window.location.protocol === "file:" || window.location.protocol === "content:" ||
                Boolean(window.AndroidBridge);
            if (isApkWebView) {
                ["btn-pwa-install", "btn-toggle-fullscreen"].forEach(function (id) {
                    var b = el(id); if (b) b.style.display = "none";
                });
            }
            var isStandalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
                (window.matchMedia && window.matchMedia("(display-mode: fullscreen)").matches) ||
                Boolean(window.navigator.standalone);
            var lbl = el("pwa-install-label");
            if (isStandalone && lbl) {
                lbl.textContent = "Terinstal";
            }
            var mLink = el("pwa-manifest-link");
            var fallbackManifest = {
                name: "(주) 아이스푸드앤바인 · Cold-Storage WMS",
                short_name: "Cold WMS",
                start_url: "./",
                scope: "./",
                display: "standalone",
                orientation: "portrait",
                background_color: "#0f172a",
                theme_color: "#0f172a",
                icons: [
                    { src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAYAAABS3GwHAAAC3UlEQVR4nO3TsQnDABAEQeHa1ZvKsltQIDjknYPJH549Puf1hapjfQAsCYA0AZAmANIEQJoASBMAaQIgTQCkCYA0AZAmANIEQJoASBMAaQIgTQCkCYA0AZAmANIEQJoASBMAaQIgTQCkCYA0AZAmANIEQJoASBMAaQIgTQCkCYA0AZAmANIEQJoASBMAaQIgTQCkCYA0AZAmANIEQJoASBMAaQIgTQCkCYA0AZAmANIEQJoASBMAaQIgTQCkCYA0AZAmANIEQJoASBMAaQIgTQCk/W0A9vzWPxWAAKZb/1QAAphu/VMBCGC69U8FIIDp1j8VgACmW/9UAAKYbv1TAQhguvVPBSCA6dY/FYAAplv/VAACmG79UwEIYLr1TwUggOnWPxWAAKZb/1QAAphu/VMBCGC69U8FIIDp1j8VgACmW/9UAAKYbv1TAQhguvVPBSCA6dY/FYAAplv/VAACmG79UwEI4DVb/18ANt36/wKw6db/F4BNt/6/AGy69f8FYNOt/y8Am279fwHYdOv/C8CmW/9fADbd+v8CsOnW/xeATbf+vwBsuvX/BWDTrf8vAJtu/X8B2HTr/wvAplv/XwA23fr/ArDp1v8XgE23/r8AbLr1/wVg063/LwCbbv1/Adh06/8LwKZb/18ANt36/wKw6db/F4BNt/6/AGy69f8FYNOt/y8Am279fwHYdOv/C8CmW/9fADbd+v8CsOnW/xeATbf+vwBsuvX/BWDTrf+fDwDuEABpAiBNAKQJgDQBkCYA0gRAmgBIEwBpAiBNAKQJgDQBkCYA0gRAmgBIEwBpAiBNAKQJgDQBkCYA0gRAmgBIEwBpAiBNAKQJgDQBkCYA0gRAmgBIEwBpAiBNAKQJgDQBkCYA0gRAmgBIEwBpAiBNAKQJgDQBkCYA0gRAmgBIEwBpAiBNAKQJgDQBkCYA0gRAmgBIEwBpAiBNAKQJgDQBkCYA0gRAmgBI+wH31cSSjTv0xQAAAABJRU5ErkJggg==", sizes: "192x192", type: "image/png", purpose: "any" },
                    { src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAgAAAAIACAYAAAD0eNT6AAALvklEQVR4nO3WwUkFUBAEwY+xm5thaRADLo+uhrrvaZnP1/fPLwDQ8rk+AAD4fwYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkATCTddv0DeJcBwETSbdc/gHcZAEwk3Xb9A3iXAcBE0m3XP4B3GQBMJN12/QN4lwHARNJt1z+AdxkATCTddv0DeJcBwETSbdc/gHcZAEwk3Xb9A3iXAcBE0m3XP4B3GQBMJN12/QN4lwHARNJt1z+AdxkATCTddv0DeJcBwETSbdc/gHcZAEwk3Xb9A3iXAcBE0m3XP4B3GQBMJN12/QN4lwHARNJt1z+AdxkATCTddv0DeJcBwETSbdc/gHcZAEwk3Xb9A3iXAcBE0m3XP4B3GQBMJN12/QN4lwHARNJt1z+AdxkATCTddv0DeJcBwETSbdc/gHcZAEwk3Xb9A3iXAcBE0m3XP4B3GQBMJN12/QN4lwHARNJt1z+AdxkATCTddv0DeJcBwETSbdc/gHcZAEwk3Xb9A3iXAcBE0m3XP4B3GQBMJN12/QN4lwHARNJt1z+AdxkATCTddv0DeJcBwETSbdc/gHcZAEwk3Xb9A3iXAcBE0m3XP4B3GQBMJN12/QN4lwHARNJt1z+AdxkATCTddv0DeJcBwETSbdc/gHcZAEwk3Xb9A3iXAcBE0m3XP4B3GQBMJN12/QN4lwHARNJt1z+AdxkATCTddv0DeJcBwETSbdc/gHcZAEwk3Xb9A3iXAcBE0m3XP4B3GQBMJN12/QN4lwHARNJt1z+AdxkATCTddv0DeJcBwETSbdc/gHcZAEwk3Xb9A3iXAcBE0m3XP4B3GQBMJN12/QN4lwHARNJt1z+AdxkATCTddv0DeJcBwERSt+v/w8YAYCKp2/X/YWMAMJHU7fr/sDEAmEjqdv1/2BgATCR1u/4/bAwAJpK6Xf8fNgYAE0ndrv8PGwOAiaRu1/+HjQHARFK36//DxgBgIqnb9f9hYwAwkdTt+v+wMQCYSOp2/X/YGABMJHW7/j9sDAAmkrpd/x82BgATSd2u/w8bA4CJpG7X/4eNAcBEUrfr/8PGAGAiqdv1/2FjADCR1O36/7AxAJhI6nb9f9gYAEwkdbv+P2wMACaSul3/HzYGABNJ3a7/DxsDgImkbtf/h40BwERSt+v/w8YAYCKp2/X/YWMAMJHU7fr/sDEAmEjqdv1/2BgATCR1u/4/bAwAJpK6Xf8fNgYAE0ndrv8PGwOAiaRu1/+HjQHARFK36//DxgBgIqnb9f9hYwAwkdTt+v+wMQCYSOp2/X/YGABMJHW7/j9sDAAmkrpd/x82BgATSd2u/w8bA4CJpG7X/4eNAcBEUrfr/8PGAGAiqdv1/2FjADCR1O36/7AxAJhI6nb9f9gYAEwkdbv+P2wMACaSul3/HzYGABNJ3a7/DxsDgImkbtf/h40BwERSt+v/w8YAYCKp2/X/YWMAMJHU7fr/sDEAmEjqdv1/2BgATCR1u/4/bAwAJpK6Xf8fNgYAE0ndrv8PGwOAiaRu1/+HjQHARFK36//DxgBgIqnb9f9hYwAwkdTt+v+wMQCYSOp2/X/YGABMJHW7/j9sDAAmkrpd/x82BgATSd2u/w8bA4CJpG7X/4eNAcBEUrfr/8PGAGAiqdv1/2FjADCR1O36/7AxAJhI6nb9f9gYAEwkdbv+P2wMACaSul3/HzYGABNJ3a7/DxsDgImkbtf/h40BwERSt+v/w8YAYCKp2/X/YWMAMJHU7fr/sDEAmEjqdv1/2BgATCR1u/4/bAwAJpK6Xf8fNgYAE0ndrv8PGwOAiaRu1/+HjQHARFK36//DxgBgIqnb9f9hYwAwkdTt+v+wMQCYSOp2/X/YGABMJHW7/j9sDAAmkrpd/x82BgATSd2u/w8bA4CJpG7X/4eNAcBEUrfr/8PGAGAiqdv1/2FjADCR1O36/7AxAJhI6nb9f9gYAEwkdbv+P2wMACaSul3/HzYGABNJ3a7/DxsDgImkbtf/h40BwERSt+v/w8YAYCKp2/X/YWMAMJHU7fr/sDEAmEjqdv1/2BgATCR1u/4/bAwAJpK6Xf8fNgYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABBkAABAkAEAAEEGAAAEGQAAEGQAAECQAQAAQQYAAAQZAAAQZAAAQJABAABBBgAABBkAABD0B9qlMirCI4DoAAAAAElFTkSuQmCC", sizes: "512x512", type: "image/png", purpose: "any" }
                ]
            };
            if (mLink && (window.location.protocol === "file:" || window.location.protocol === "content:")) {
                mLink.href = URL.createObjectURL(new Blob([JSON.stringify(fallbackManifest)], { type: "application/manifest+json" }));
            } else if (mLink && window.location.protocol === "https:") {
                fetch("./manifest.json", { method: "HEAD" }).then(function (r) {
                    if (!r || !r.ok) {
                        mLink.href = URL.createObjectURL(new Blob([JSON.stringify(fallbackManifest)], { type: "application/manifest+json" }));
                    }
                }).catch(function () {});
            }
            if ("serviceWorker" in navigator && (window.location.protocol === "https:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
                navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(function () {});
            }
        } catch (e) {}
    })();

    window.addEventListener("beforeinstallprompt", function (e) {
        e.preventDefault();
        deferredPwaPrompt = e;
        var lbl = el("pwa-install-label");
        if (lbl) lbl.textContent = "Install APK";
    });

    window.addEventListener("appinstalled", function () {
        deferredPwaPrompt = null;
        var lbl = el("pwa-install-label");
        if (lbl) lbl.textContent = "Terinstal";
        toast("Cold WMS berhasil diinstal ke layar utama!");
    });

    window.WMS.installPwaApp = function () {
        if (deferredPwaPrompt && typeof deferredPwaPrompt.prompt === "function") {
            deferredPwaPrompt.prompt();
            deferredPwaPrompt.userChoice.then(function (choice) {
                if (choice && choice.outcome === "accepted") {
                    toast("Menginstal Cold WMS ke perangkat...");
                }
                deferredPwaPrompt = null;
            }).catch(function () {});
            return;
        }
        var isStandalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || Boolean(window.navigator.standalone);
        if (isStandalone) {
            toast("Aplikasi sudah berjalan dalam mode layar penuh terinstal.");
            return;
        }
        if (window.location.protocol === "file:" || window.location.protocol === "content:") {
            toast("Buka tautan GitHub Pages di Chrome lalu ketuk 'Tambahkan ke Layar Utama' untuk menginstal.");
        } else {
            toast("Ketuk menu browser (⋮) → 'Tambahkan ke Layar Utama' / 'Instal Aplikasi'.");
        }
    };

    window.WMS.toggleFullscreenMode = function () {
        var docEl = document.documentElement;
        var isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        if (!isFs) {
            var reqFs = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.msRequestFullscreen;
            if (reqFs) {
                reqFs.call(docEl).then(function () {
                    toast("Mode layar penuh aktif.");
                }).catch(function () {
                    toast("Gunakan 'Install App' untuk membuka penuh tanpa bar browser.");
                });
            } else {
                toast("Gunakan 'Install App' untuk membuka penuh tanpa bar browser.");
            }
        } else {
            var exitFs = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
            if (exitFs) {
                exitFs.call(document).catch(function () {});
            }
        }
    };

    window.__coldWmsPublishWidget = publishWidgetData;
    setInterval(publishWidgetData, 60000);
    window.addEventListener("scroll", updateFloatTop, { passive: true });
    updateFloatTop();
    setText("app-version", "Cold WMS v" + APP_VERSION);
    renderAll();
    initIndexedDb();
})();
