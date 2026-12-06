#!/usr/bin/env node
/*
 * Gera as páginas em inglês (/en/) e espanhol (/es/) a partir do index.html
 * (português) e das traduções em assets/js/i18n.js.
 *
 * Uso: node tools/build-langs.js
 * Rode sempre que alterar textos no index.html ou no i18n.js, e faça commit
 * dos arquivos en/index.html e es/index.html gerados.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://www.pousadabrisadocardeiro.com.br';
const LANGS = {
  en: { html: 'en', og: 'en_US', path: '/en/' },
  es: { html: 'es', og: 'es_ES', path: '/es/' }
};

const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'assets/js/i18n.js'), 'utf8'), sandbox);
const DICT = sandbox.window.I18N;

const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escText(s).replace(/"/g, '&quot;');

function build(lang) {
  const conf = LANGS[lang];
  const dict = DICT[lang];
  const missing = new Set();
  const tr = (key, fallback) => {
    if (dict[key] != null) return dict[key];
    missing.add(key);
    return fallback;
  };
  let html = src;

  // Textos simples: <tag data-i18n="chave">texto</tag>
  html = html.replace(/(<(\w+)\b[^>]*\bdata-i18n="([^"]+)"[^>]*>)([^<]*)(<\/\2>)/g,
    (m, open, tag, key, text, close) => open + escText(tr(key, text)) + close);

  // Textos com HTML: <tag data-i18n-html="chave">...<em>..</em></tag>
  html = html.replace(/(<(\w+)\b[^>]*\bdata-i18n-html="([^"]+)"[^>]*>)([\s\S]*?)(<\/\2>)/g,
    (m, open, tag, key, inner, close) => open + tr(key, inner) + close);

  // Atributos: data-i18n-attr="attr:chave;attr2:chave2"
  html = html.replace(/<[^>]*\bdata-i18n-attr="([^"]+)"[^>]*>/g, (tagStr, map) => {
    map.split(';').forEach((pair) => {
      const i = pair.indexOf(':');
      const attr = pair.slice(0, i).trim();
      const key = pair.slice(i + 1).trim();
      if (!attr || !key) return;
      const re = new RegExp('(\\s' + attr + '=")([^"]*)(")');
      if (re.test(tagStr)) {
        tagStr = tagStr.replace(re, (mm, a, val, b) => a + escAttr(tr(key, val)) + b);
      } else {
        const v = dict[key];
        if (v != null) tagStr = tagStr.replace(/\s*\/?>$/, (end) => ' ' + attr + '="' + escAttr(v) + '"' + end);
      }
    });
    return tagStr;
  });

  // Cabeçalho: idioma, canonical, Open Graph
  const url = SITE + conf.path;
  html = html
    .replace('<html lang="pt-BR"', '<html lang="' + conf.html + '"')
    .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + url + '">')
    .replace(/<meta property="og:url" content="[^"]*">/, '<meta property="og:url" content="' + url + '">')
    .replace(/<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="' + escAttr(dict['meta.title']) + '">')
    .replace(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="' + escAttr(dict['meta.description']) + '">');
  const locales = ['pt_BR', 'en_US', 'es_ES'];
  html = html.replace(/  <meta property="og:locale" content="[^"]*">\n(  <meta property="og:locale:alternate" content="[^"]*">\n)*/,
    '  <meta property="og:locale" content="' + conf.og + '">\n' +
    locales.filter((l) => l !== conf.og).map((l) => '  <meta property="og:locale:alternate" content="' + l + '">\n').join(''));

  // Caminhos relativos passam a ser absolutos (a página fica em /en/ ou /es/)
  html = html
    .replace(/(["\s,])assets\//g, '$1/assets/')
    .replace('href="site.webmanifest"', 'href="/site.webmanifest"');

  html = html.replace('<head>', '<head>\n  <!-- Gerado por tools/build-langs.js a partir do index.html. Não edite este arquivo. -->');

  const outDir = path.join(ROOT, lang);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), html);
  console.log(lang + '/index.html gerado' + (missing.size ? ' — sem tradução (ficou em PT): ' + [...missing].join(', ') : ''));
}

Object.keys(LANGS).forEach(build);
