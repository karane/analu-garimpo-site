// Pixel da Meta (código base + eventos). O número vem de data-pixel; só é incluído quando aprovado em data/ofertas.json.
// Os eventos só avisam a Meta: não cancelam nem atrasam o clique.
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init', document.currentScript.dataset.pixel);
fbq('track', 'PageView');

(() => {
  const clique = (e) => {
    if (e.type === "auxclick" && e.button !== 1) return; // botão do meio também abre o link
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    if (a.href.startsWith("https://chat.whatsapp.com/")) fbq("track", "Lead");
    if (a.matches(".oc-cta, .vbody, .vfscta")) fbq("trackCustom", "CliqueOferta", { produto: a.closest(".oc, .vcard").querySelector("h3").textContent }); // botões "Ver a oferta" e "Ver na <loja>"
  };
  document.addEventListener("click", clique, true);
  document.addEventListener("auxclick", clique, true);
})();
