// Back redirect: no primeiro "voltar", leva para outra oferta. Só uma vez; o segundo "voltar" sai.
// Uso: <script src="/back-redirect.js" data-to="/destino" data-comprado="pedido-x"></script>
(function () {
  var me = document.currentScript;
  window.backRedirect = function (to, bought) {
    // A chave inclui o destino: cada oferta aparece uma vez, mesmo nos vários checkouts.
    var key = "voltar:" + location.pathname + ":" + to;
    try {
      if (sessionStorage.getItem(key)) return function () {};
      // Não oferece o que a pessoa já comprou.
      if (bought && JSON.parse(localStorage.getItem(bought) || "null")?.status === "paid") {
        return function () {};
      }
    } catch (e) {
      return function () {};
    }
    // Cada entrada do histórico recebe um número; "voltar" é cair num número abaixo do topo.
    var top = 0;
    function push() {
      if (!top) {
        history.replaceState(Object.assign({}, history.state, { voltar: 0 }), "");
      }
      top += 1;
      history.pushState(Object.assign({}, history.state, { voltar: top }), "", location.href);
    }
    // Ao abrir: já vale no Safari e nos navegadores de dentro de aplicativos.
    push();
    // No primeiro toque: o Chrome só respeita histórico criado depois de um toque.
    // "click" não dispara ao rolar a tela, por isso não usamos "touchend".
    var events = ["click", "keydown"];
    function disarm() {
      events.forEach(function (name) {
        removeEventListener(name, onTap, true);
      });
    }
    function onTap() {
      disarm();
      push();
    }
    function back(event) {
      var level = event.state && event.state.voltar;
      if (typeof level !== "number" || level >= top) return;
      try {
        sessionStorage.setItem(key, "1");
      } catch (e) {
        return;
      }
      location.replace(to);
    }
    events.forEach(function (name) {
      addEventListener(name, onTap, true);
    });
    addEventListener("popstate", back);
    return function () {
      disarm();
      removeEventListener("popstate", back);
    };
  };
  if (me && me.dataset.to) window.backRedirect(me.dataset.to, me.dataset.comprado);
})();
