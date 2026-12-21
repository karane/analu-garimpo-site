import { canShowImage, canShowVideo } from "@/lib/platforms";

// Licença vencida? (prazo opcional; vale até o fim do dia informado, horário de Brasília)
export function licenseValid(p, now = Date.now()) {
  if (!p.video_expires) return true;
  const t = Date.parse(`${p.video_expires}T23:59:59-03:00`);
  return Number.isFinite(t) && now <= t;
}

/**
 * Mídia que PODE aparecer no site. Todas as condições valem ao mesmo tempo:
 * plataforma aprovada com imagens permitidas, mídia do produto ativa e autorização/fonte registradas.
 * Disponibilidade pública de um vídeo nunca é autorização.
 */
export function mediaFor(p, plat, now = Date.now()) {
  const on = p.media_active == null || Number(p.media_active) === 1;
  const image = canShowImage(plat) && on && p.image_url && p.image_authorized && p.image_source ? p.image_url : null;
  const video =
    canShowVideo(plat) && on && p.video_url && p.video_authorized && p.video_source && p.video_owner && p.video_license && licenseValid(p, now)
      ? p.video_url
      : null;
  // Capa do PRÓPRIO vídeo (quadro do vídeo da titular): segue a permissão de vídeo, não a de fotos de loja.
  const poster = video && p.video_poster ? p.video_poster : null;
  return { image, video, poster };
}
