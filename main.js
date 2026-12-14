import { createMap, addGeoJSON, fitMap, getGeoJSON } from "https://cdn.jsdelivr.net/gh/crootjs/lib@0.0.16/map.js";

const URL_DATA = new URL("peta_ulbi.geojson", import.meta.url).href;

createMap("peta", { center: [107.575657, -6.874506], zoom: 15 });

let removeJalanFn = null;
let removeBangunanFn = null;
let removeLokasiFn = null;

let cacheGaris = [];
let cacheGedung = [];
let cacheTitikLain = [];
let cacheTitikAwal = null;
let cacheTitikAkhir = null;

function createPopupNode(title, bodyText) {
    const container = document.createElement("div");
    if (title) {
        const strong = document.createElement("b");
        strong.textContent = title;
        container.appendChild(strong);
        if (bodyText) {
            container.appendChild(document.createElement("br"));
        }
    }
    if (bodyText) {
        container.appendChild(document.createTextNode(bodyText));
    }
    return container;
}

function setStatus(teks) {
    const el = document.getElementById("status");
    if (el) {
        el.textContent = teks;
        el.hidden = !teks;
    }
}

function hitungJarak(a, b) {
    const R = 6371000;
    const rad = (derajat) => (derajat * Math.PI) / 180;
    const dLat = rad(b[1] - a[1]);
    const dLng = rad(b[0] - a[0]);
    const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}

function panjangGaris(koordinat) {
    let total = 0;
    for (let i = 1; i < koordinat.length; i++) {
        total += hitungJarak(koordinat[i - 1], koordinat[i]);
    }
    return total;
}

function formatJarak(meter) {
    if (meter >= 1000) {
        return (meter / 1000).toFixed(2).replace(".", ",") + " km";
    }
    return Math.round(meter) + " m";
}

function formatKoordinat(posisi) {
    return posisi[1].toFixed(5) + ", " + posisi[0].toFixed(5);
}

function calculateFare(distanceInKm) {
    const baseFare = 5000;
    const perKmRate = 2000;
    let total = baseFare + (distanceInKm * perKmRate);

    if (total < 10000) {
        total = 10000;
    }
    return total;
}

function renderLayerJalan(visible) {
    if (removeJalanFn) {
        removeJalanFn();
        removeJalanFn = null;
    }
    if (visible && cacheGaris.length > 0) {
        const rute = { type: "FeatureCollection", features: cacheGaris };
        const removeCasing = addGeoJSON("peta", rute, {
            style: { stroke: "#1e293b", strokeWidth: 8, strokeOpacity: 0.8 },
            popup: false,
        });
        const removeLine = addGeoJSON("peta", rute, {
            style: { stroke: "#fa7268", strokeWidth: 4.5 },
            popup: (feature) => createPopupNode("Ruas Jalan:", feature.properties.label || "Ruas rute GeoRide"),
        });
        removeJalanFn = () => {
            if (removeCasing) removeCasing();
            if (removeLine) removeLine();
        };
    }
}

function renderLayerBangunan(visible) {
    if (removeBangunanFn) {
        removeBangunanFn();
        removeBangunanFn = null;
    }
    if (visible && cacheGedung.length > 0) {
        removeBangunanFn = addGeoJSON("peta", { type: "FeatureCollection", features: cacheGedung }, {
            style: {
                fill: "#f59e0b",
                fillOpacity: 0.2,
                stroke: "#fbbf24",
                strokeWidth: 1.5,
                strokeOpacity: 0.85
            },
            popup: (feature) => createPopupNode("Gedung:", feature.properties.label || "Area Kampus ULBI")
        });
    }
}

function renderLayerLokasi(visible) {
    if (removeLokasiFn) {
        removeLokasiFn();
        removeLokasiFn = null;
    }
    if (visible && cacheTitikAwal && cacheTitikAkhir) {
        const removeLain = cacheTitikLain.length > 0
            ? addGeoJSON("peta", { type: "FeatureCollection", features: cacheTitikLain }, {
                style: { fill: "#0d9488", stroke: "#ffffff", strokeWidth: 2, radius: 5.5 },
                popup: (feature) => createPopupNode("Lokasi:", feature.properties.label || "Area ULBI"),
            })
            : null;
        const removeAwal = addGeoJSON("peta", { type: "Point", coordinates: cacheTitikAwal }, {
            style: { fill: "#2ec4b6", stroke: "#ffffff", strokeWidth: 3, radius: 9 },
            popup: () => createPopupNode("Titik Awal:", "Pasar Cibogo"),
        });
        const removeAkhir = addGeoJSON("peta", { type: "Point", coordinates: cacheTitikAkhir }, {
            style: { fill: "#fa7268", stroke: "#ffffff", strokeWidth: 3, radius: 10 },
            popup: () => createPopupNode("Titik Tujuan:", "Universitas Logistik dan Bisnis Internasional (ULBI)"),
        });
        removeLokasiFn = () => {
            if (removeLain) removeLain();
            if (removeAwal) removeAwal();
            if (removeAkhir) removeAkhir();
        };
    }
}

function tampilkanRute(data) {
    if (!data || !data.features) {
        setStatus("Data GeoJSON tidak valid.");
        return;
    }

    cacheGaris = data.features.filter(
        (f) => f.geometry && f.geometry.type === "LineString"
    );
    cacheGedung = data.features.filter(
        (f) => f.geometry && f.geometry.type === "Polygon"
    );
    const titikLokasi = data.features.filter(
        (f) => f.geometry && f.geometry.type === "Point"
    );

    if (cacheGaris.length === 0) {
        setStatus("Tidak ada LineString di file GeoJSON.");
        return;
    }

    const fiturAwal = titikLokasi.find((f) =>
        (f.properties?.label || "").toLowerCase().includes("pasar cibogo")
    );
    const fiturAkhir =
        titikLokasi.find((f) =>
            (f.properties?.label || "").toLowerCase().includes("universitas logistik")
        ) ||
        titikLokasi.find((f) =>
            (f.properties?.label || "").trim().toLowerCase() === "ulbi"
        );
    const ruteAkhir =
        cacheGaris.find((f) =>
            (f.properties?.label || "").toLowerCase().includes("menuju ulbi")
        ) || cacheGaris[cacheGaris.length - 1];

    cacheTitikAwal = fiturAwal
        ? fiturAwal.geometry.coordinates
        : cacheGaris[0].geometry.coordinates[0];
    const koordinatAkhir = ruteAkhir.geometry.coordinates;
    cacheTitikAkhir = fiturAkhir
        ? fiturAkhir.geometry.coordinates
        : koordinatAkhir[koordinatAkhir.length - 1];
    cacheTitikLain = titikLokasi.filter((f) => f !== fiturAwal && f !== fiturAkhir);

    renderLayerBangunan(true);
    renderLayerJalan(true);
    renderLayerLokasi(true);

    fitMap("peta", { type: "FeatureCollection", features: cacheGaris }, 60);

    updateGeometryWidget(cacheGaris.length, cacheGedung.length, titikLokasi.length || 2);
    isiPanel(cacheGaris, cacheTitikAwal, cacheTitikAkhir);
    setStatus("");
}

function updateGeometryWidget(countJalan, countBangunan, countLokasi) {
    const elCountJalan = document.getElementById("countJalan");
    const elCountBangunan = document.getElementById("countBangunan");
    const elCountLokasi = document.getElementById("countLokasi");
    if (elCountJalan) elCountJalan.textContent = countJalan;
    if (elCountBangunan) elCountBangunan.textContent = countBangunan;
    if (elCountLokasi) elCountLokasi.textContent = countLokasi;

    const elSubJalan = document.getElementById("subJalan");
    const elSubBangunan = document.getElementById("subBangunan");
    const elSubLokasi = document.getElementById("subLokasi");
    if (elSubJalan) elSubJalan.textContent = `${countJalan} garis jalan`;
    if (elSubBangunan) elSubBangunan.textContent = `${countBangunan} area bangunan`;
    if (elSubLokasi) elSubLokasi.textContent = `${countLokasi} titik lokasi`;
}

function isiPanel(garis, awal, akhir) {
    let totalMeter = 0;
    let totalTitik = 0;
    const daftar = document.getElementById("daftarRuas");
    if (daftar) daftar.textContent = "";

    garis.forEach((fitur, i) => {
        const koordinat = fitur.geometry.coordinates;
        const meter = panjangGaris(koordinat);
        totalMeter += meter;
        totalTitik += koordinat.length;

        if (daftar) {
            const li = document.createElement("li");
            const nama = document.createElement("span");
            const jarak = document.createElement("span");
            jarak.className = "ruas-jarak";
            nama.textContent = fitur.properties.label || "Ruas " + (i + 1);
            jarak.textContent = formatJarak(meter);
            li.append(nama, jarak);
            daftar.appendChild(li);
        }
    });

    const elKoorAwal = document.getElementById("koorAwal");
    const elKoorAkhir = document.getElementById("koorAkhir");
    if (elKoorAwal) elKoorAwal.textContent = formatKoordinat(awal);
    if (elKoorAkhir) elKoorAkhir.textContent = formatKoordinat(akhir);

    const elStatJarak = document.getElementById("statJarak");
    const elStatJarakMeter = document.getElementById("statJarakMeter");
    if (elStatJarak) elStatJarak.textContent = formatJarak(totalMeter);
    if (elStatJarakMeter) elStatJarakMeter.textContent = Math.round(totalMeter) + " meter";

    const elStatRuas = document.getElementById("statRuas");
    const elStatTitik = document.getElementById("statTitik");
    if (elStatRuas) elStatRuas.textContent = garis.length;
    if (elStatTitik) elStatTitik.textContent = totalTitik;

    const jarakKm = totalMeter / 1000;
    const tarif = calculateFare(jarakKm);
    const elTarif = document.getElementById("fare-price");
    if (elTarif) {
        elTarif.textContent = `Rp ${tarif.toLocaleString("id-ID")}`;
    }
}

const toggleJalan = document.getElementById("toggle-jalan");
if (toggleJalan) {
    toggleJalan.addEventListener("change", (e) => {
        renderLayerJalan(e.target.checked);
    });
}

const toggleBangunan = document.getElementById("toggle-bangunan");
if (toggleBangunan) {
    toggleBangunan.addEventListener("change", (e) => {
        renderLayerBangunan(e.target.checked);
    });
}

const toggleLokasi = document.getElementById("toggle-lokasi");
if (toggleLokasi) {
    toggleLokasi.addEventListener("change", (e) => {
        renderLayerLokasi(e.target.checked);
    });
}

getGeoJSON(URL_DATA, (response) => {
    if (response && response.data) {
        tampilkanRute(response.data);
    } else {
        fetch(URL_DATA)
            .then((res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json();
            })
            .then((data) => tampilkanRute(data))
            .catch((err) => {
                console.error("Gagal membaca file GeoJSON:", err);
                const hint = window.location.protocol === "file:"
                    ? " Buka halaman lewat Live Server atau HTTP server lokal."
                    : "";
                setStatus(`Gagal memuat peta_ulbi.geojson.${hint}`);
            });
    }
});

const btnPesan = document.getElementById("btn-pesan");
if (btnPesan) {
    btnPesan.addEventListener("click", () => {
        alert("Mencari driver GeoRide terdekat di sekitar Pasar Cibogo untuk rute ke ULBI...");
    });
}