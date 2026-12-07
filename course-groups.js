/* ==========================================================================
   COURSE GROUPS — the presentation pool and the draw
   The pool comes from grouping.txt: one block per group, members listed
   with their student number, the leader marked 組長.
   ========================================================================== */

const LINES = [
  "第 1 組學生名單",
  "1123513 組長\t李昕倫",
  "1133504\t張璟礽",
  "1133508\t葉佳佳",
  "1133512\t羅健安",
  "1133519\t王詠臻",
  "",
  "第 2 組學生名單",
  "1113554\t湖阮英風",
  "1123528\t洪允恩",
  "1123529 組長\t王瑞安",
  "1133525\t張晏溱",
  "",
  "第 3 組學生名單",
  "1133506 組長\t王名彰",
  "1133514\t江柏霖",
  "1133515\t李立帆",
  "1133516\t周宸岑",
  "1133520\t應賢毅",
  "",
  "第 4 組學生名單",
  "1133540\t沙學諾",
  "1133541\t席武牧",
  "1133550\t巴圖也",
  "1133564 組長\t范化樂",
  "1133581\t黎胡仲信",
  "",
  "第 5 組學生名單",
  "1133511\t鄭向言",
  "1133521\t陳志豪",
  "1133566\t艾字裴",
  "1133571 組長\t阿克馬",
  "",
  "第 6 組學生名單",
  "1123746\t艾宜",
  "1123828\t林麗雅",
  "1123829\t唐銘成",
  "1133569\t阿芙莎娜",
  "1133827 組長\t古以諾",
  "",
  "第 7 組學生名單",
  "1123547\t娜姿碧",
  "1143531\t百文",
  "1143534 組長\t努爾蘇丹",
  "1143568\t範英壽",
  "1143725\t陳熙恩",
  "",
  "第 8 組學生名單",
  "1133523 組長\t郭昀漢",
  "1133551\t黎英光",
  "1133556\t阿曼圖爾",
  "1133570\t阿雷克",
  "1133643\t林明日",
  "",
  "第 9 組學生名單",
  "1123594\t安舒卡",
  "1133544\t賴心慈",
  "1133548\t施慧純",
  "1133561 組長\t杜樂可",
  "1133562\t妲莉",
  "",
  "第 10 組學生名單",
  "1133529\t古麗婷",
  "1133532\t丘俽瑋",
  "1133538\t丘庭建",
  "1133584\t張守忠",
  "1133831 組長\t渡邊萌愛",
  "",
  "第 11 組學生名單",
  "1143523\t周易霆",
  "1143537\t阮雲慶",
  "1143825 組長\t西菲萊",
  "1143839\t賽瑟涅",
  "",
  "第 12 組學生名單",
  "1123551 組長\t蘇旦諾",
  "1133533\t江其德",
  "1133576\t温子健",
  "",
  "第 13 組學生名單",
  "1103512 組長\t陳冠宏",
  "1113569\t陳紹翊",
  "1133527\t蘇佾丞"
];

export const GROUPING_TEXT = LINES.join("\n");

/* "第 3 組學生名單" starts a group; "1123513 組長<TAB>李昕倫" adds a member. */
export function parsePool(text) {
  const groups = [];
  let current = null;

  String(text || "").split(/\r?\n/).forEach(line => {
    const trimmed = line.trim();
    if (!trimmed) return;

    const head = trimmed.match(/第\s*(\d+)\s*組/);
    if (head) {
      current = { no: Number(head[1]), members: [] };
      groups.push(current);
      return;
    }

    if (!current) return;

    const leader = /組長/.test(trimmed);
    const cleaned = trimmed.replace(/組長/g, " ").trim();
    const parts = cleaned.split(/[\t]+|\s{2,}|\s+/).filter(Boolean);
    if (parts.length < 2) return;

    current.members.push({ id: parts[0], name: parts.slice(1).join(" "), leader });
  });

  return groups.map(group => ({
    no: group.no,
    members: group.members,
    leader: (group.members.find(member => member.leader) || {}).name || "",
    size: group.members.length
  }));
}

export function defaultPool() {
  return parsePool(GROUPING_TEXT);
}

/* Unbiased shuffle with the browser's crypto source. */
function randomInt(max) {
  const ceiling = Math.floor(0xFFFFFFFF / max) * max;
  const buffer = new Uint32Array(1);
  let value = 0;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= ceiling);
  return value % max;
}

export function shuffle(list) {
  const items = list.slice();
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const swap = items[i];
    items[i] = items[j];
    items[j] = swap;
  }
  return items;
}

export function groupCode(poolNo) {
  return "G" + String(poolNo).padStart(2, "0");
}
