import Link from "next/link";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacidade e links de afiliados | Garimpo Society" };

// Informação que só o responsável conhece: se não foi informada, dizemos isso, sem inventar.
const UNDEFINED = "Ainda não definido pelo responsável pelo site.";

export default async function Privacidade() {
  const s = Object.fromEntries((await query("SELECT key, value FROM settings")).map((r) => [r.key, r.value]));
  const contact = s.contact;

  return (
    <main className="legal">
      <p><Link href="/">← Voltar ao início</Link></p>
      <h1>Privacidade e links de afiliados</h1>

      <h2>Quem somos</h2>
      <p>
        A Garimpo Society é uma curadoria independente de ofertas online. Não é loja e não representa, nem é parceira
        oficial ou endossada por nenhuma das plataformas citadas.
      </p>

      <h2>Responsável e contato</h2>
      <p>
        <strong>Responsável pelo site:</strong> {s.priv_controller || UNDEFINED}
        {s.priv_controller_doc ? <> ({s.priv_controller_doc})</> : null}
        <br />
        <strong>Contato para assuntos de privacidade:</strong>{" "}
        {contact ? <a href={`mailto:${contact}`}>{contact}</a> : UNDEFINED}
        <br />
        <strong>Encarregado (DPO):</strong> {s.priv_dpo || "Não informado."}
      </p>

      <h2>Publicidade e links de afiliada</h2>
      <p>
        Os produtos exibidos são links de afiliada: se você comprar depois de clicar, podemos receber uma comissão, sem
        custo extra para você. Cada item é identificado como publicidade. Ao clicar, você vai direto ao site da
        plataforma indicada, que cuida de pagamento, entrega e atendimento. Preços e disponibilidade mudam nas
        plataformas, então confira sempre lá.
      </p>

      <h2>O que este site registra</h2>
      <ul>
        <li>
          <strong>Cliques:</strong> quando você toca em um produto ou no botão do grupo, o navegador envia ao nosso
          servidor um aviso simples (qual item foi clicado). Guardamos só a contagem, com data e hora. O envio é
          independente e não altera nem atrasa o seu acesso ao destino. Não guardamos nome, e-mail, telefone nem IP
          nesse registro.
        </li>
        <li>
          <strong>Visualizações:</strong> contamos quantas vezes cada produto foi exibido, agregado por dia. Para não
          contar a mesma aba várias vezes, o navegador guarda uma marca temporária (sessionStorage) que some ao
          fechar a aba.
        </li>
        <li>
          <strong>Proteção contra abuso:</strong> para limitar contagens artificiais, o servidor usa o endereço IP
          apenas na memória, transformado em um código embaralhado com um valor aleatório que muda a cada
          reinício. Esse código não é gravado no banco de dados.
        </li>
        <li>
          <strong>Cookies:</strong> o site público não usa cookies de rastreamento nem de publicidade, e não usamos
          Google Analytics, pixels ou ferramentas semelhantes. Existe um cookie de sessão apenas na área de
          administração.
        </li>
        <li>
          <strong>Hospedagem e infraestrutura:</strong> os serviços que hospedam o site e o banco de dados podem
          registrar dados técnicos de acesso (como endereço IP) em seus próprios logs, para segurança e operação.
        </li>
        <li>
          <strong>Imagens de terceiros:</strong> algumas imagens podem ser carregadas de servidores externos; nesse
          caso, o servidor da imagem pode receber o endereço IP de quem visita o site.
        </li>
      </ul>

      <h2>Bases legais</h2>
      <p>{s.priv_legal_basis || UNDEFINED}</p>

      <h2>Prazo de retenção</h2>
      <p>{s.priv_retention || UNDEFINED}</p>

      <h2>Fornecedores</h2>
      <p>{s.priv_suppliers || UNDEFINED}</p>

      <h2>Transferência internacional de dados</h2>
      <p>{s.priv_transfer || UNDEFINED}</p>

      <h2>Sites de terceiros</h2>
      <p>
        Ao clicar em um produto ou no convite do grupo, você sai do nosso site. A plataforma ou o aplicativo de
        mensagens passa a tratar seus dados conforme a própria política de privacidade.
      </p>

      <h2>Seus direitos</h2>
      <p>
        Como não mantemos cadastro nem dados que identifiquem você neste site, não há conta para consultar ou apagar.
        Se tiver dúvidas, ou quiser remover um depoimento seu publicado aqui, fale com a gente
        {contact ? <> pelo e-mail <a href={`mailto:${contact}`}>{contact}</a>.</> : " pelo contato indicado acima, quando definido."}
      </p>
    </main>
  );
}
