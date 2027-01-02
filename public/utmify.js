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

  // Script de UTMs: mantém a origem do anúncio nos links entre as páginas.
  var utms = document.createElement("script");
  utms.async = true;
  utms.defer = true;
  utms.src = "https://cdn.utmify.com.br/scripts/utms/latest.js";
  utms.setAttribute("data-utmify-prevent-xcod-sck", "");
  utms.setAttribute("data-utmify-prevent-subids", "");
  document.head.appendChild(utms);
})();
