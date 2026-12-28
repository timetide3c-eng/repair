// 產生租用的店用的那一套網頁（shop.html、shop-form.html…）：node shoppages.mjs
// 內容跟拾機的一樣，只換開頭寫死的店名、說明、圖示——LINE、FB 的預覽卡片讀的就是這些，不會等程式把店名換掉。
// 改了 index、form、my、mall、sell、admin 這幾頁，或版本加一，就要再跑一次，兩邊一起上傳。不要直接改 shop*.html
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = process.argv[2] || dirname(fileURLToPath(import.meta.url)), HOME = 'https://timetide3c-eng.github.io/repair/';
const PAGES = {
  'index.html': ['shop.html', '手機維修', '線上填維修單，查維修進度、花費和保固。'],
  'form.html': ['shop-form.html', '填維修單', '手機送修先填這張，填完跟店員報手機末三碼就可以。'],
  'my.html': ['shop-my.html', '我的紀錄', '用電話登入，看維修進度、購買紀錄、花費和保固。'],
  'mall.html': ['shop-mall.html', '商城', '二手機、保護貼、充電線。先在線上預訂，到店看過再付錢。'],
  'sell.html': ['shop-sell.html', '手機回收同意書', '要把手機賣給店裡，先填這張同意書。'],
  'admin.html': ['shop-admin.html', '店家後台', '維修單、庫存、報表，店裡的人登入。'],
};
for (const [from, [to, title, about]] of Object.entries(PAGES)) {
  let page = readFileSync(join(dir, from), 'utf8');
  // 每一處都要剛好找到，找不到就停下來，不要產生一份漏換的
  const swap = (what, now, must = true) => { const n = page.split(what).length - 1; if (typeof what === 'string' ? n !== 1 && (must || n) : !what.test(page) && must) throw new Error(`${from}：找到 ${n} 個「${what}」`); page = page.replace(what, () => now); };
  swap('<!doctype html>\n', `<!doctype html>\n<!-- 從 ${from} 產生的，不要直接改（shoppages.mjs） -->\n`);
  if (from === 'index.html') swap("location.replace('admin.html' + location.search + location.hash)", "location.replace('shop-admin.html' + location.search + location.hash)"); // 掃標籤進來的
  swap(/<script>\/\[\?&\]s=\/i\.test\(location\.search\) && .*<\/script>\n/, `<script>/[?&]s=/i.test(location.search) || location.replace('${from === 'index.html' ? './' : from}' + location.search + location.hash); /* 沒寫是哪一家店，就是拾機自己的 */</script>\n`);
  swap(/<title>.*<\/title>\n(<meta name="description" content="[^"]*">\n)?/, `<title>${title}</title>\n<meta name="description" content="${about}">\n<meta property="og:type" content="website">\n<meta property="og:title" content="${title}">\n<meta property="og:description" content="${about}">\n<meta property="og:image" content="${HOME}shop-card.png">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n`);
  swap('<link rel="icon" href="icon.svg" type="image/svg+xml">', '<link rel="icon" href="shop-icon.png">');
  swap('<link rel="apple-touch-icon" href="apple-touch-icon.png">', '<link rel="apple-touch-icon" href="shop-icon.png">');
  swap('<link rel="manifest" href="site.webmanifest">\n', '', false);
  // 店名和 LOGO 等程式換上去，之前先空著
  page = page.replace(/<img data-shop="logo" src="logo\.svg" alt="拾機"[^>]*>/g, '<span class="plate one" data-shop="logo"></span>').replace(/(<(h1|p) data-shop="name">).*?(<\/\2>)/g, '$1　$3').replace(/(<span data-shop="name">).*?(<\/span>)/g, '$1店家$2');
  const left = page.split('\n').map((x, i) => [i + 1, x]).filter(([, x]) => /拾機|logo\.svg|icon\.svg|apple-touch-icon\.png/.test(x.replace(/<!--.*?-->|\/\*.*?\*\//g, '').replace(/<footer class="own">.*?<\/footer>|<span class="rented">.*?<\/span>/g, '')));
  if (left.length) throw new Error(`${from}：還有拾機的字\n${left.map((x) => x.join(': ')).join('\n').slice(0, 600)}`);
  writeFileSync(join(dir, to), page);
  console.log(to);
}
