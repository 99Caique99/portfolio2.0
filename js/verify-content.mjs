/* Confere se o site novo mantém tudo que vinha do site antigo (content-inventory.json).
   Uso: node js/verify-content.mjs   (sai com código 1 se algo faltar) */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const inv = JSON.parse(readFileSync(join(raiz, 'content-inventory.json'), 'utf8'));
const html = readFileSync(join(raiz, 'index.html'), 'utf8');
const config = await import(join(raiz, 'js/config.js'));

const decode = (s) => s.replace(/&amp;/g, '&');
const tem = (t) => decode(html).includes(t);
const resultados = [];
const checar = (nome, ok) => resultados.push([ok ? 'ok ' : 'FALTA', nome]);

// fotos
checar('foto antiga (og:image e Sobre)', tem(inv.foto.src));
checar(`alt "${inv.foto.alt}"`, tem(`alt="${inv.foto.alt}"`));
checar('foto do hero no HTML', tem(inv.foto_hero.arquivo));

// projetos
for (const p of inv.projetos) {
    checar(`projeto ${p.numero} nome`, tem(p.nome));
    checar(`projeto ${p.numero} link`, tem(`href="${p.link}"`));
    checar(`projeto ${p.numero} imagem`, tem(p.imagem));
    checar(`projeto ${p.numero} alt`, tem(`alt="${p.alt}"`));
    checar(`projeto ${p.numero} descrição exata`, tem(p.descricao));
    checar(`projeto ${p.numero} tipo e ano`, tem(p.tipo) && tem(p.ano));
    const tag = decode(html).match(new RegExp(`<a[^>]*href="${p.link.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}"[^>]*>`));
    checar(`projeto ${p.numero} abre em nova aba (target _blank + noopener)`, !!tag && /target="_blank"/.test(tag[0]) && /rel="noopener"/.test(tag[0]));
}

// formulário
const f = inv.formulario;
const form = decode(html).match(/<form[^>]*>/)?.[0] || '';
checar('formulário: action', form.includes(`action="${f.action}"`));
checar('formulário: method post', /method="post"/.test(form));
checar('formulário: target _blank', /target="_blank"/.test(form));
checar('formulário: id e name', form.includes(`id="${f.id}"`) && form.includes(`name="${f.name}"`));
for (const c of f.campos) checar(`campo ${c}`, tem(`name="${c}"`));
for (const id of f.ids_campos) checar(`id ${id}`, tem(`id="${id}"`));
checar('EMAIL obrigatório', /name="EMAIL"[^>]*required/.test(html));
checar('honeypot', tem(`name="${f.honeypot}"`));
checar('botão subscribe', tem(`name="${f.botao.name}"`) && tem(`id="${f.botao.id}"`));

// LINKS
for (const k of Object.keys(inv.links_redes.chaves)) {
    checar(`LINKS.${k} existe em config.js`, k in config.LINKS);
    checar(`link "${k}" no HTML`, tem(`data-link="${k}"`));
}

// SEO
checar('lang pt-BR', /<html lang="pt-BR"/.test(html));
for (const k of ['og:url', 'og:image', 'og:title', 'og:description', 'og:type', 'og:locale']) {
    checar(`meta ${k}`, tem(`property="${k}" content="${inv.seo[k]}"`));
}
checar('title', tem(`<title>${inv.seo.title}</title>`));
checar('description', tem(`name="description" content="${inv.seo.description}"`));
checar('theme-color novo', tem(`name="theme-color" content="${inv.seo['theme-color_novo']}"`));

// nada inventado
checar('SERVICOS sem preço inventado (só null ou número preenchido pelo Caíque)', config.SERVICOS.every((s) => s.aPartirDe === null || typeof s.aPartirDe === 'number'));
checar('DEPOIMENTOS é uma lista', Array.isArray(config.DEPOIMENTOS));
checar('SCORES vazio ou com data da medição', config.SCORES === null || !!config.SCORES.data);
checar('imagens removidas não voltaram', inv.imagens_removidas.every((u) => !html.includes(u.split('?')[0])));
checar('um único <h1>', (html.match(/<h1[\s>]/g) || []).length === 1);

for (const [s, n] of resultados) console.log(`${s}  ${n}`);
const faltas = resultados.filter(([s]) => s !== 'ok ').length;
console.log(`\n${resultados.length - faltas}/${resultados.length} itens ok`);
process.exit(faltas ? 1 : 0);
