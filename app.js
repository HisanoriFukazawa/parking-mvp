// ====== 設定 ======
const RADIUS_M = 800;
const LIMIT = 5;

// ====== 状態 ======
let origin = null; // { lat, lng, label }
let selectedParking = null;

let map = null;
let originMarker = null;
let parkingMarkers = new Map(); // id -> marker

// 「詳細→戻る」のために、どのタブから詳細に入ったかを記録
let lastActiveTab = "list1";

// ====== ダミーデータ（後でAPIに差し替える想定） ======
async function fetchParkings(/*originLatLng*/) {
  // 実運用ではここを API 取得に置き換える
  // 検証用：東京駅近辺っぽい座標をいくつか配置
  return [
    {
      id: "p1",
      name: "サンプル駐車場A",
      lat: 35.68130,
      lng: 139.76700,
      vacancy: "空車",
      maxDailyYen: 1800,
      hourlyYen: 300,
      address: "東京都千代田区丸の内（サンプル）",
    },
    {
      id: "p2",
      name: "サンプル駐車場B",
      lat: 35.68055,
      lng: 139.76580,
      vacancy: "混雑",
      maxDailyYen: 2400,
      hourlyYen: 400,
      address: "東京都千代田区丸の内（サンプル）",
    },
    {
      id: "p3",
      name: "サンプル駐車場C",
      lat: 35.68220,
      lng: 139.76920,
      vacancy: "満車",
      maxDailyYen: 2200,
      hourlyYen: 350,
      address: "東京都千代田区丸の内（サンプル）",
    },
    {
      id: "p4",
      name: "サンプル駐車場D",
      lat: 35.67990,
      lng: 139.76790,
      vacancy: "空車",
      maxDailyYen: 1600,
      hourlyYen: 250,
      address: "東京都千代田区丸の内（サンプル）",
    },
    {
      id: "p5",
      name: "サンプル駐車場E",
      lat: 35.68310,
      lng: 139.76620,
      vacancy: "空車",
      maxDailyYen: 2000,
      hourlyYen: 330,
      address: "東京都千代田区丸の内（サンプル）",
    },
    {
      id: "p6",
      name: "サンプル駐車場F（800m外の想定）",
      lat: 35.68850,
      lng: 139.77050,
      vacancy: "空車",
      maxDailyYen: 1500,
      hourlyYen: 220,
      address: "東京都千代田区（サンプル）",
    },
  ];
}

// ====== ユーティリティ ======
function haversineMeters(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function yen(n) {
  if (n == null) return "-";
  return `${n.toLocaleString("ja-JP")}円`;
}

function badgeClass(vacancy) {
  if (vacancy === "空車") return "ok";
  if (vacancy === "混雑") return "warn";
  return "danger";
}

function setSummary(text) {
  document.getElementById("summary1").textContent = text;
  document.getElementById("summary2").textContent = text;
}

function showDetail(show) {
  const el = document.getElementById("detail");
  el.classList.toggle("hidden", !show);
}

// ====== タブ制御 ======
function activateTab(tabName) {
  document.querySelectorAll(".tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabName);
  });

  document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
  document.getElementById(`panel-${tabName}`).classList.add("active");

  lastActiveTab = tabName;

// ★ 地図タブが開かれた瞬間にサイズ再計算
  if (tabName === "map" && map) {
    setTimeout(() => {
      map.invalidateSize();
    }, 100);
  }
}

// ====== 地図 ======
function initMap() {
  map = L.map("map").setView([35.681236, 139.767125], 15);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
}

function clearParkingMarkers() {
  for (const [, m] of parkingMarkers) map.removeLayer(m);
  parkingMarkers.clear();
}

function renderMap(originLatLng, parkings) {
  if (!map) initMap();

  if (originMarker) map.removeLayer(originMarker);
  originMarker = L.marker([originLatLng.lat, originLatLng.lng]).addTo(map);
  originMarker.bindPopup(`指定地点：${originLatLng.label ?? ""}`).openPopup();

  clearParkingMarkers();

  parkings.forEach((p) => {
    const m = L.marker([p.lat, p.lng]).addTo(map);
    m.bindPopup(
      `<b>${escapeHtml(p.name)}</b><br/>空き状況：${escapeHtml(p.vacancy)}<br/>距離：${Math.round(
        p.distanceM
      )}m`
    );
    m.on("click", () => openDetail(p.id));
    parkingMarkers.set(p.id, m);
  });

  // 表示範囲を調整（原点+候補）
  const bounds = L.latLngBounds([[originLatLng.lat, originLatLng.lng]]);
  parkings.forEach((p) => bounds.extend([p.lat, p.lng]));
  map.fitBounds(bounds.pad(0.25));
}

function focusParkingOnMap(p) {
  activateTab("map");
  if (!map) initMap();
  map.setView([p.lat, p.lng], 17);
  const m = parkingMarkers.get(p.id);
  if (m) m.openPopup();
}

// XSS対策（簡易）
function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// ====== リスト描画 ======
let lastComputed = []; // 計算済み・表示対象（最大5件）

function renderLists(parkingsTop5) {
  const list1 = document.getElementById("list1");
  const list2 = document.getElementById("list2");
  list1.innerHTML = "";
  list2.innerHTML = "";

  // リスト1：空き状況 / 1日最大 / 距離
  parkingsTop5.forEach((p) => {
    list1.appendChild(makeItem(p, {
      center: { label: "1日最大料金", value: yen(p.maxDailyYen) },
      right: { label: "距離", value: `${Math.round(p.distanceM)}m` },
    }));
  });

  // リスト2：空き状況 / 時間料金 / 距離
  parkingsTop5.forEach((p) => {
    list2.appendChild(makeItem(p, {
      center: { label: "時間料金", value: `${yen(p.hourlyYen)}/h` },
      right: { label: "距離", value: `${Math.round(p.distanceM)}m` },
    }));
  });
}

function makeItem(p, metaSpec) {
  const li = document.createElement("li");
  li.className = "item";
  li.tabIndex = 0;

  li.innerHTML = `
    <div class="itemTop">
      <div class="itemTitle">${escapeHtml(p.name)}</div>
      <div class="badge ${badgeClass(p.vacancy)}">${escapeHtml(p.vacancy)}</div>
    </div>
    <div class="itemMeta">
      <div class="metaBox">
        <div class="k">空き状況</div>
        <div class="v">${escapeHtml(p.vacancy)}</div>
      </div>
      <div class="metaBox">
        <div class="k">${escapeHtml(metaSpec.center.label)}</div>
        <div class="v">${escapeHtml(metaSpec.center.value)}</div>
      </div>
      <div class="metaBox">
        <div class="k">${escapeHtml(metaSpec.right.label)}</div>
        <div class="v">${escapeHtml(metaSpec.right.value)}</div>
      </div>
    </div>
  `;

  li.addEventListener("click", () => openDetail(p.id));
  li.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") openDetail(p.id);
  });

  return li;
}

// ====== 詳細 ======
function openDetail(parkingId) {
  const p = lastComputed.find((x) => x.id === parkingId);
  if (!p) return;

  selectedParking = p;

  document.getElementById("detailTitle").textContent = p.name;
  document.getElementById("detailVacancy").textContent = p.vacancy ?? "-";
  document.getElementById("detailDistance").textContent = `${Math.round(p.distanceM)}m`;
  document.getElementById("detailMaxDaily").textContent = yen(p.maxDailyYen);
  document.getElementById("detailHourly").textContent = p.hourlyYen != null ? `${yen(p.hourlyYen)}/h` : "-";
  document.getElementById("detailAddress").textContent = p.address ?? "-";

  // Google Mapsリンク（目的地にピン）
  const g = document.getElementById("openGoogleMapsLink");
  g.href = `https://www.google.com/maps?q=${encodeURIComponent(`${p.lat},${p.lng}`)}&z=18`;

  showDetail(true);
}

function closeDetail() {
  showDetail(false);
  activateTab(lastActiveTab); // 「戻る」要件
}

// ====== 検索（800m以内 + 距離順 + 5件） ======
async function searchFromOrigin(newOrigin) {
  origin = newOrigin;

  setSummary(`指定地点：${origin.label}（半径${RADIUS_M}m、距離順に${LIMIT}件）`);

  const all = await fetchParkings(origin);

  const computed = all
    .map((p) => ({
      ...p,
      distanceM: haversineMeters(origin.lat, origin.lng, p.lat, p.lng),
    }))
    .filter((p) => p.distanceM <= RADIUS_M)
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, LIMIT);

  lastComputed = computed;

  renderLists(computed);
  renderMap(origin, computed);

  if (computed.length === 0) {
    document.getElementById("mapHint").textContent =
      "800m以内に駐車場がありません（検証用データ）。";
  } else {
    document.getElementById("mapHint").textContent =
      "マーカーをクリックしても詳細を開けます。";
  }
}

// ====== 住所→緯度経度（OpenStreetMap Nominatim。キー不要） ======
async function geocodeAddress(query) {
  // Nominatimは利用ポリシーがあるため、検証用途の軽い利用に留めてください。
  const url =
    `https://nominatim.openstreetmap.org/search?` +
    new URLSearchParams({
      q: query,
      format: "json",
      limit: "1",
    }).toString();

  const res = await fetch(url, {
    headers: {
      // ブラウザでは任意UA指定が効かない場合がありますが、最低限Refererは付きます
      "Accept": "application/json",
    },
  });

  if (!res.ok) throw new Error("住所検索に失敗しました。");
  const data = await res.json();
  if (!data || data.length === 0) return null;

  return {
    lat: Number(data[0].lat),
    lng: Number(data[0].lon),
    label: query,
  };
}

// ====== 現在地 ======
function getCurrentLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("このブラウザは位置情報に対応していません。"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: "現在地",
        });
      },
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });
}

// ====== イベント紐づけ ======
document.addEventListener("DOMContentLoaded", () => {
  // tabs
  document.querySelectorAll(".tab").forEach((b) => {
    b.addEventListener("click", () => activateTab(b.dataset.tab));
  });

  // search by address
  document.getElementById("searchAddressBtn").addEventListener("click", async () => {
    const q = document.getElementById("addressInput").value.trim();
    if (!q) return;

    try {
      setSummary("住所を検索中...");
      const r = await geocodeAddress(q);
      if (!r) {
        setSummary("住所が見つかりませんでした。別の表記で試してください。");
        return;
      }
      await searchFromOrigin(r);
    } catch (e) {
      setSummary(`住所検索エラー：${e.message ?? e}`);
    }
  });

  // current location
  document.getElementById("useCurrentBtn").addEventListener("click", async () => {
    try {
      setSummary("現在地を取得中...");
      const r = await getCurrentLocation();
      await searchFromOrigin(r);
    } catch (e) {
      setSummary("現在地取得に失敗しました（許可/設定をご確認ください）。");
    }
  });

  // detail back
  document.getElementById("detailBackBtn").addEventListener("click", closeDetail);

  // focus on map
  document.getElementById("focusOnMapBtn").addEventListener("click", () => {
    if (!selectedParking) return;
    showDetail(false);
    focusParkingOnMap(selectedParking);
  });

  // 初期地図だけ表示
  initMap();

  searchFromOrigin({ lat: 35.317136, lng: 139.551157, label: "鎌倉市農協連即売所（レンバイ）" });

});
