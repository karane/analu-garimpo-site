import { instagramHandle, instagramLink, DEFAULT_INSTAGRAM } from "../src/lib/profile.js";
import fs from "node:fs";
let fail = 0;
const t = (n, ok) => { console.log((ok ? "OK    " : "FALHA ") + n); if (!ok) fail++; };
t("@ e link de perfil viram o nome", instagramHandle("@anapetriz") === "anapetriz" && instagramHandle("https://www.instagram.com/anapetriz/?hl=pt") === "anapetriz");
t("outro site e script são recusados", !instagramHandle("https://mal.example/x") && !instagramHandle('a"><script>'));
t("Instagram padrão da Analu", instagramLink({}).url === "https://www.instagram.com/anapetriz/" && DEFAULT_INSTAGRAM === "anapetriz");
t("painel pode trocar o @", instagramLink({ profile_instagram: "outra.conta" }).handle === "outra.conta" && instagramLink({ profile_instagram: "lixo!!" }).handle === DEFAULT_INSTAGRAM);
// A página pública só pode divulgar Instagram e WhatsApp (nenhum outro perfil da titular).
const pub = ["src/app/page.js", "src/app/layout.js", "src/app/privacidade/page.js", "src/components/VideoCard.js"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
t("site público sem TikTok, Pinterest, YouTube ou Facebook da titular", !/pinterest|youtube|facebook|tiktok\.com|Meu TikTok|No TikTok|perfil do TikTok/i.test(pub) && !fs.existsSync("src/components/TikTokWall.js"));
process.exit(fail ? 1 : 0);
