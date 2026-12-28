// Pixel e contagem ao vivo das páginas de desconto.
const dados=document.currentScript.dataset;
// Meta Pixel: só carrega quando o número está configurado no servidor.
fetch("/api/pagamentos").then(r=>r.json()).then(({pixelId})=>{if(!/^\d{5,20}$/.test(pixelId||""))return;const f=window.fbq=window._fbq=function(){f.callMethod?f.callMethod(...arguments):f.queue.push(arguments)};f.queue=[];f.loaded=true;f.version="2.0";f.push=f;const s=document.createElement("script");s.async=true;s.src="https://connect.facebook.net/en_US/fbevents.js";document.head.append(s);f("init",pixelId);f("track","PageView");f("track","ViewContent",{content_name:document.title,value:Number(dados.value),currency:"BRL"})}).catch(()=>{});
// Avisa o painel que há uma pessoa nesta página.
let visitante="";try{visitante=localStorage.getItem("visitante-croche")||"";if(!visitante)localStorage.setItem("visitante-croche",visitante=crypto.randomUUID())}catch(e){visitante=crypto.randomUUID()}
const avisar=()=>{if(document.visibilityState==="visible")fetch("/api/online",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:visitante,page:dados.page}),keepalive:true}).catch(()=>{})};
avisar();setInterval(avisar,45000);document.addEventListener("visibilitychange",avisar);
