// Back redirect: no primeiro "voltar", leva para outra oferta. Só uma vez; o segundo "voltar" sai.
// Uso: <script src="/back-redirect.js" data-to="/destino" data-comprado="pedido-x"></script>
(function () {
  var me = document.currentScript;
  window.backRedirect = function (to, bought) {
    var key = "voltar:" + location.pathname;
    try {
      if (sessionStorage.getItem(key)) return function () {};
      // Não oferece o que a pessoa já comprou.
      if (bought && JSON.parse(localStorage.getItem(bought) || "null")?.status === "paid") {
        return function () {};
      }
    } catch (e) {
      return function () {};
    }
    var armed = false;
    var events = ["pointerup", "touchend", "keydown"];
    // O navegador só respeita o histórico criado depois de um toque da pessoa.
    function arm() {
      if (armed) return;
      armed = true;
      history.replaceState(Object.assign({}, history.state, { voltar: true }), "");
      history.pushState(null, "", location.href);
    }
    function back(event) {
      if (!armed || !event.state || !event.state.voltar) return;
      try {
        sessionStorage.setItem(key, "1");
      } catch (e) {
        return;
      }
      location.replace(to);
    }
    events.forEach(function (name) {
      addEventListener(name, arm, true);
    });
    addEventListener("popstate", back);
    return function () {
      events.forEach(function (name) {
        removeEventListener(name, arm, true);
      });
      removeEventListener("popstate", back);
    };
  };
  if (me && me.dataset.to) window.backRedirect(me.dataset.to, me.dataset.comprado);
})();
