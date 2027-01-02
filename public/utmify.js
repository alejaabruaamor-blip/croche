// Pixel da UTMify (rastreamento de origem das visitas).
(function () {
  if (window.utmifyCarregado) return;
  window.utmifyCarregado = true;
  window.pixelId = "6b37e27f080a43f1c8a8ee7d";
  var script = document.createElement("script");
  script.async = true;
  script.defer = true;
  script.src = "https://cdn.utmify.com.br/scripts/pixel/pixel.js";
  document.head.appendChild(script);
})();
