'use strict';

// Art is kept in a 100-unit square so the same drawing works on cards and in a kit.
function drawGearArt(canvas, kind, index) {
  const g = canvas.getContext('2d');
  const ink = '#231c1a', cream = '#fff3ce', gold = '#ffc15c', bronze = '#af6136';
  const steel = '#98b4ba', silver = '#deefea', iron = '#506776', red = '#eb5547';
  const leaf = '#86c353', lime = '#dbf77e', pine = '#336b49', aqua = '#69e4d0';
  const size = Math.min(canvas.width, canvas.height);

  function shape(path, color, width = 4.5) {
    const contour = new Path2D(path);
    g.fillStyle = color;
    g.fill(contour);
    if (width > 0) {
      g.lineWidth = width;
      g.strokeStyle = ink;
      g.stroke(contour);
    }
  }
  function fill(path, color) {
    shape(path, color, 0);
  }
  function line(path, color = ink, width = 3) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke(new Path2D(path));
  }
  function oval(x, y, rx, ry, color, width = 0) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    if (width > 0) {
      g.lineWidth = width;
      g.strokeStyle = ink;
      g.stroke();
    }
  }
  function rivet(x, y) {
    oval(x, y, 4, 4, gold, 2.5);
    oval(x - 1, y - 1, 1.5, 1.5, cream);
  }
  function glint(x, y, radius, color = cream) {
    g.save();
    g.translate(x, y);
    g.scale(radius / 10, radius / 10);
    shape('M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12Z', color, 1.6);
    g.restore();
  }
  function sprout() {
    shape('M48 39 Q17 39 14 12 Q43 9 48 39Z', leaf, 3.5);
    shape('M48 39 Q50 9 83 10 Q82 37 48 39Z', leaf, 3.5);
    line('M29 23 L48 39 L68 21 M48 39 L48 48', pine, 4);
    line('M55 24 Q61 15 73 15', lime, 3);
  }

  function core() {
    sprout();
    shape('M22 48 Q26 30 52 34 Q85 29 85 59 Q87 86 55 90 Q18 89 15 67 Q12 56 22 48Z', '#cc874b');
    fill('M19 61 Q24 75 53 74 Q75 75 82 55 Q86 86 54 87 Q22 86 19 61', '#985439');
    oval(50, 60, 22, 21, gold, 3);
    shape('M50 75 L35 58 L41 48 L58 48 L65 58Z', red, 3);
    fill('M50 72 L50 59 L62 58Z', '#a2293a');
    line('M41 56 L44 52 L50 52 M28 44 L32 41', cream, 3);
    oval(73, 47, 3, 4, '#8b4d2e');
    glint(76, 27, 9);
  }
  function muscle() {
    shape('M16 66 L31 28 L27 22 L39 11 L58 15 L63 28 L52 36 L44 33 L40 51 Q57 31 73 49 L83 44 L91 72 Q76 86 60 81 Q48 89 24 82 Q10 77 16 66Z', '#ee9a5d');
    fill('M19 69 Q32 76 49 69 Q67 80 86 57 L89 71 Q74 82 60 78 Q42 88 20 77Z', '#bd5938');
    line('M36 60 Q52 36 70 49 M42 33 L31 28 M47 67 Q60 73 72 61');
    line('M21 64 L31 39 M49 50 Q55 45 62 47 M38 18 L45 18', '#ffdfa0', 5);
    line('M70 25 L78 14 M77 34 L90 29', gold, 5);
  }
  function fist(knuckle = false) {
    g.translate(49, 50);
    g.rotate(-.22);
    g.translate(-49, -50);
    shape('M28 62 L73 61 L71 86 L26 86Z', knuckle ? iron : '#ac4435');
    shape('M17 49 L17 27 Q19 16 33 20 Q40 9 52 17 Q64 12 70 23 Q88 18 84 43 L78 57 L65 71 L32 69Z', knuckle ? steel : '#f7b269');
    fill('M23 44 Q38 53 80 40 L76 55 L63 68 L33 66Z', knuckle ? iron : '#ba603f');
    line('M33 21 L32 38 Q40 45 50 38 L52 18 M50 38 Q56 46 67 42 L69 24 M67 42 Q76 48 81 42');
    shape('M24 65 L14 48 L21 34 L47 36 Q54 50 34 51 L43 59Z', knuckle ? '#879594' : '#e99250', 3.5);
    line('M26 69 L71 72 M29 78 L67 80', knuckle ? steel : gold, 4);
    if (knuckle) {
      shape('M19 30 L23 8 L34 21 L46 5 L55 21 L72 12 L80 33Z', silver, 3);
      shape('M15 27 L84 26 L83 41 L17 41Z', bronze, 4);
      [26, 49, 73].forEach(x => rivet(x, 34));
    } else {
      line('M25 26 L26 25 M40 23 L44 22 M58 24 L61 24 M25 41 L36 41', cream, 5);
    }
  }
  function tooth(burnt = false) {
    g.translate(50, 50);
    g.rotate(.23);
    g.translate(-50, -50);
    shape('M50 18 C18 2 5 33 23 54 Q28 84 40 87 Q46 85 46 66 Q50 51 55 67 Q56 91 64 86 Q73 80 79 53 C98 13 68 7 50 18Z', burnt ? '#7d6969' : cream);
    fill('M20 39 Q38 61 68 42 Q78 35 80 21 Q87 33 76 52 Q68 81 63 83 Q60 80 57 64 Q52 48 43 62 L39 82 Q30 71 26 50Z', burnt ? '#47383f' : '#d3bda0');
    line('M27 35 Q26 22 39 24', burnt ? '#d89e79' : '#fff', 6);
    if (burnt) {
      line('M52 20 L46 36 L56 42 L47 54 M55 43 L72 40 L66 59', '#ff8541', 5);
      fill('M31 48 L36 68 L39 56Z', '#f25d30');
    } else {
      line('M43 19 Q49 23 57 22', '#b39678', 3);
      glint(72, 19, 12);
    }
  }
  function skin() {
    shape('M10 36 L58 16 L90 31 L82 71 L42 86 L12 73Z', '#af613f');
    fill('M42 85 L44 61 L87 40 L80 69Z', '#804538');
    shape('M11 55 L59 35 L88 46 L84 58 L42 74 L10 62Z', '#ea8a63', 3);
    shape('M10 35 L56 13 L91 28 L88 42 L43 64 L10 51Z', gold);
    fill('M12 35 L56 16 L86 28 L43 48Z', '#efaf65');
    line('M13 37 L43 50 L88 30 M43 50 L43 62');
    line('M25 33 L52 21 M54 63 L77 53', cream);
    oval(46, 33, 5, 3, bronze);
    oval(62, 28, 3, 2, bronze);
    oval(43, 40, 2, 2, bronze);
  }
  function boot(type = 'leg') {
    const metal = type === 'iron', fast = type === 'grease';
    const body = metal ? steel : fast ? '#e96738' : '#edac63';
    const shade = metal ? iron : fast ? '#a33931' : '#b76539';
    if (!metal) line('M11 39 L26 39 M7 52 L21 52 M10 65 L17 65', fast ? gold : cream, 5);
    shape('M41 14 L73 23 L62 53 Q94 55 89 78 L70 84 L19 80 L19 65 L29 54Z', body);
    fill('M42 26 L61 34 L49 58 L39 63 L64 67 L86 63 L87 76 L23 75 L22 66 L33 54Z', shade);
    shape('M39 12 L77 22 L72 38 L34 28Z', metal ? silver : '#d75836', 4);
    shape('M18 69 L67 73 L90 68 L91 80 L66 87 L18 81Z', metal ? '#62747a' : '#50372a', 4);
    line('M44 18 L64 23 M72 59 L79 61 M33 62 L45 40', cream, 4);
    if (fast) {
      shape('M44 35 L14 20 L19 33 L31 37 L18 37 L25 46 L44 51Z', gold, 3);
      line('M54 43 L65 47 M49 50 L60 54', cream, 4);
    }
    if (metal) {
      shape('M29 49 L52 47 L65 64 L40 71 L22 63Z', steel, 3);
      rivet(40, 58);
      rivet(63, 29);
    }
  }
  function eye() {
    shape('M7 50 Q46 -9 93 48 Q53 108 7 50Z', cream);
    fill('M12 49 Q44 1 87 46 Q51 17 12 49Z', '#bd9471');
    oval(51, 48, 23, 24, '#64cfb2', 3.5);
    oval(52, 48, 12, 17, ink);
    oval(43, 39, 7, 6, '#fff');
    oval(60, 55, 3, 3, cream);
    line('M23 71 L14 79 M35 78 L30 88 M66 76 L73 84', gold, 4);
    glint(76, 23, 12);
  }
  function roots(leech = false) {
    if (!leech) sprout();
    else shape('M19 24 L44 12 L58 23 L82 15 L76 43 L31 47Z', '#9d483e');
    shape('M25 43 L42 34 L65 34 L78 43 L68 60 L84 77 L61 68 L57 58 L51 72 L29 88 L39 66 L38 55 L24 67 L9 65 L25 56Z', leech ? '#bd5444' : '#d69858');
    line('M35 44 L45 40 L61 40 M44 59 L45 68 L39 75', leech ? '#fc9566' : cream, 4);
    if (leech) {
      oval(49, 36, 22, 19, '#ff8a73', 3.5);
      oval(49, 36, 16, 13, '#481b36');
      fill('M37 28 L41 36 L45 24 L50 32 L55 24 L59 36 L62 29 Q49 17 37 28 M39 45 L45 37 L50 48 L56 38 L60 45Z', cream);
      oval(64, 80, 5, 7, red, 2);
    } else line('M60 48 L65 59 M31 50 L26 58', '#905031', 3);
  }
  function bolt() {
    line('M17 33 L28 33 M10 48 L21 48 M67 68 L86 68 M72 56 L93 56', cream, 4);
    shape('M47 10 L79 10 L56 40 L83 40 L26 91 L40 56 L17 56Z', gold);
    fill('M51 13 L70 13 L36 49 L26 49Z', '#fff993');
    fill('M46 47 L73 44 L37 78 L53 54Z', '#ed792e');
    glint(82, 23, 7);
  }
  function heart() {
    shape('M50 87 Q7 60 10 36 Q15 6 41 19 L50 27 Q72 3 88 30 Q102 55 50 87Z', red);
    fill('M15 46 Q52 80 87 31 Q95 53 50 83 Q21 63 15 46Z', '#b03243');
    line('M21 36 Q22 25 33 26 M65 26 L70 25', '#ffb087', 6);
    line('M23 51 L39 51 L46 39 L53 63 L61 48 L74 48', cream, 5);
  }
  function clover() {
    line('M45 51 Q59 65 33 88', ink, 12);
    line('M45 51 Q59 65 33 88', leaf, 5);
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(50, 47);
      g.rotate(.4 + i * Math.PI / 2);
      shape('M0 2 Q-24 -15 -17 -30 Q-12 -41 0 -32 Q9 -42 17 -32 Q25 -17 0 2Z', leaf, 3.5);
      fill('M0 -1 L1 -29 Q10 -39 15 -30 Q20 -20 0 -1Z', '#49994f');
      line('M-8 -16 L0 -11 L8 -17', lime, 3);
      g.restore();
    }
    oval(50, 47, 6, 6, gold, 3);
    glint(81, 17, 9);
  }

  function charm() {
    oval(43, 23, 13, 14, gold, 4);
    oval(43, 23, 6, 7, '#553128', 3);
    shape('M16 45 L37 27 L69 29 L86 55 L75 78 L43 89 L15 72Z', bronze);
    shape('M15 44 L39 26 L66 30 L79 53 L67 73 L40 80 L15 66Z', gold, 3.5);
    oval(47, 53, 20, 20, '#713d30', 3);
    oval(45, 51, 15, 15, steel, 3);
    line('M36 56 L53 44', ink, 5);
    line('M24 44 L38 33 M45 63 L53 60', cream, 4);
    glint(76, 32, 9);
  }
  function spring(rust = false) {
    g.translate(50, 50);
    g.rotate(.34);
    g.translate(-50, -50);
    const coil = 'M28 26 Q20 12 55 14 Q89 15 63 29 L28 41 Q18 45 28 50 L69 60 Q81 67 69 72 L30 83';
    const wrap = 'M71 38 L31 30 Q20 27 28 21 M30 62 L69 50 Q82 43 71 38 M30 62 Q16 67 30 75 L69 85';
    for (const wire of [coil, wrap]) {
      line(wire, ink, 15);
      line(wire, rust ? '#c9683f' : steel, 9);
      line(wire, rust ? '#ffa24e' : silver, 3);
    }
    if (rust) {
      oval(59, 44, 5, 4, '#873d30');
      oval(29, 68, 5, 4, '#873d30');
      oval(68, 84, 5, 4, '#873d30');
    } else glint(27, 36, 11);
  }
  function shield(slate = false) {
    shape('M12 27 L49 10 L86 25 L80 60 Q70 80 47 89 Q22 76 16 59Z', slate ? '#788594' : bronze);
    shape('M22 32 L49 20 L75 31 L71 57 Q66 69 47 79 Q28 67 25 54Z', slate ? '#46546a' : gold, 3);
    if (slate) {
      fill('M24 33 L47 23 L44 75 L30 61Z', '#66788b');
      line('M67 29 L53 40 L61 49 L45 61 M62 50 L73 46');
      line('M25 38 L41 30', silver, 4);
    } else {
      line('M22 40 L48 52 L75 39 M26 56 L47 66 L70 55');
      fill('M50 24 L71 33 L50 45Z M50 55 L70 45 L68 53 L50 62Z', '#db7734');
      line('M29 35 L46 27', cream, 5);
      rivet(49, 48);
    }
    rivet(21, 29);
    rivet(77, 29);
  }
  function shard(glass = false) {
    shape('M18 73 L35 33 L70 8 L76 50 L49 87Z', glass ? '#61bbc9' : '#cf3042');
    fill('M23 71 L37 35 L66 14 L47 58Z', glass ? '#b0ecf8' : '#ff725e');
    fill('M48 60 L68 17 L72 48Z', glass ? '#ebfffe' : '#fc9e63');
    fill('M48 82 L49 62 L71 52Z', glass ? '#347998' : '#8b1640');
    line('M23 73 L48 59 L68 15 M48 59 L72 49 M48 59 L49 83', '#372e415e', 2.5);
    line('M31 61 L39 39 L52 29', cream, 4);
    glint(29, 27, 11);
    shape('M64 82 L77 62 L85 75Z', glass ? silver : red, 3);
  }
  function moss() {
    shape('M17 41 L73 34 L86 56 L69 79 L40 86 L16 70Z', '#92603e');
    line('M28 59 L32 73 L47 77 M49 61 L46 69 M72 43 L76 56 L66 69', '#503226', 4);
    shape('M13 46 Q6 31 22 28 Q21 12 40 17 Q54 6 67 23 Q87 16 87 38 Q98 55 76 57 Q73 78 61 60 Q56 46 41 55 Q26 71 20 50Z', leaf);
    fill('M17 39 Q29 48 38 38 Q48 49 57 39 Q66 43 73 35 Q83 47 85 31 Q95 52 73 54 Q69 70 63 56 Q52 41 38 54 Q23 62 17 39', pine);
    line('M19 35 L28 31 L32 23 M45 24 Q53 17 59 25 M70 30 L78 29', lime, 5);
  }
  function bearing() {
    oval(50, 50, 39, 39, steel, 4.5);
    oval(50, 50, 31, 31, iron, 3.5);
    for (let i = 0; i < 8; i++) {
      const x = 50 + 23 * Math.cos(i * Math.PI / 4);
      const y = 50 + 23 * Math.sin(i * Math.PI / 4);
      oval(x, y, 7.5, 7.5, '#98acaf', 2.5);
      oval(x - 2, y - 2, 3, 3, silver);
    }
    oval(50, 50, 16, 16, gold, 3);
    oval(50, 50, 8, 8, ink);
    glint(22, 25, 11);
  }
  function lens(scope = false) {
    if (!scope) {
      line('M58 59 L83 85', ink, 19);
      line('M58 59 L83 85', bronze, 11);
      line('M74 70 L68 76', gold, 4);
    } else g.translate(7, 7);
    oval(43, 43, 34, 34, scope ? steel : gold, 4.5);
    oval(43, 43, 26, 26, scope ? '#376a62' : '#478ca9', 3);
    fill('M23 48 Q21 20 47 20 L60 27 L29 59Z', scope ? '#65b381' : '#8ed9ed');
    line('M26 39 Q28 30 36 27', cream, 5);
    if (scope) {
      line('M43 5 L43 31 M43 55 L43 81 M5 43 L31 43 M55 43 L81 43', ink, 5);
      oval(43, 43, 5, 5, red, 2);
    } else glint(67, 20, 10);
  }
  function magnet() {
    g.translate(53, 53);
    g.scale(.92, .92);
    g.rotate(-.6);
    g.translate(-50, -50);
    shape('M15 18 L37 18 L37 56 C37 73 63 73 63 56 L63 18 L85 18 L85 56 C85 103 15 103 15 56Z', red);
    fill('M19 59 Q48 98 82 55 C82 98 19 98 19 59Z', '#aa3340');
    shape('M15 15 H37 V36 H15Z M63 15 H85 V36 H63Z', steel, 4);
    line('M21 21 L29 21 M69 21 L77 21 M23 43 L23 54', cream, 4);
    line('M54 16 L45 28 L54 28 L46 42', gold, 4);
  }
  function pouch() {
    shape('M30 37 L19 16 L39 19 L53 10 L66 19 L80 15 L65 38 Q94 58 84 79 Q68 94 23 85 Q2 65 30 37Z', '#bf7842');
    fill('M18 57 Q12 75 51 73 Q79 68 73 45 Q96 73 76 82 Q9 96 18 57Z', '#905039');
    line('M29 36 L67 36 M36 34 L32 25 M57 33 L59 22', ink, 9);
    line('M29 36 L67 36 M67 36 L75 48', gold, 5);
    line('M24 56 L30 46', '#ffda89', 5);
    oval(52, 61, 16, 15, gold, 3);
    shape('M51 51 L60 60 L52 71 L44 61Z', bronze, 2);
  }
  function stone() {
    shape('M13 72 L20 28 L47 12 L76 18 L87 58 L73 82 L34 87Z', '#8986af');
    fill('M58 27 L71 21 L84 58 L71 80 L33 84 L18 72 L61 66Z', '#574872');
    fill('M23 29 L48 15 L69 20 L56 27Z', '#cfbcdf');
    line('M38 32 L39 61 L54 43 L31 46 L49 63', ink, 9);
    line('M38 32 L39 61 L54 43 L31 46 L49 63', aqua, 4);
    line('M69 43 L76 58 L68 68', '#bdb2e4', 3);
    glint(75, 26, 9);
  }
  function hide() {
    shape('M13 50 L24 13 L40 33 L61 7 L64 36 L89 20 L80 52Z', silver);
    shape('M12 45 L67 28 L85 40 L78 78 L44 88 L14 72Z', '#aa5844');
    fill('M16 51 L34 72 L60 64 L81 43 L75 75 L45 85 L16 71Z', '#7a3940');
    for (const x of [27, 47, 67]) {
      const y = 56 - (x - 27) / 4;
      g.save();
      g.translate(x, y);
      oval(0, 0, 9, 7, iron, 3);
      shape('M-7 -1 L2 -20 L7 1Z', silver, 2.5);
      g.restore();
    }
    line('M32 76 L48 79 L65 73', '#e49562', 3);
  }
  function flame() {
    shape('M44 9 Q70 23 66 44 L80 31 Q99 63 72 83 Q50 98 24 80 Q5 64 18 37 L29 49 Q27 31 41 25Z', '#e1472a');
    fill('M51 25 Q73 47 57 59 L75 51 Q81 77 55 86 Q20 88 23 56 L36 66 Q30 45 51 25Z', '#ff9831');
    fill('M50 48 Q58 61 54 66 L65 62 Q66 85 48 84 Q31 82 38 64 L44 71Z', '#ffef86');
    line('M20 16 L23 23 M81 13 L76 18', gold, 5);
  }
  function needle() {
    shape('M15 87 L29 55 L82 12 L76 31 L44 72Z', steel);
    fill('M22 80 L32 57 L78 18 L39 62Z', silver);
    shape('M23 45 L54 74 L62 66 L32 37Z', gold, 4);
    line('M28 71 L42 56 M52 45 L67 31', cream, 3);
    glint(74, 30, 11);
  }
  function tonic() {
    shape('M38 11 L63 11 L60 30 L39 30Z', bronze, 4);
    shape('M35 23 L66 23 L66 32 L61 34 L61 41 Q94 58 72 83 Q52 94 29 84 Q7 62 38 41 L38 34 L35 32Z', silver);
    fill('M26 62 Q32 55 47 59 Q62 64 74 56 Q86 88 48 85 Q24 86 26 62Z', '#4aad99');
    line('M27 61 Q34 54 47 59 Q62 64 74 56', '#1a7665', 3);
    line('M39 32 L62 32');
    line('M34 59 L42 50 M34 68 L35 71 M40 27 L51 27', '#fff', 4);
    fill('M48 62 H55 V68 H61 V75 H55 V81 H48 V75 H42 V68 H48Z', cream);
    glint(74, 28, 8);
  }
  function fang() {
    shape('M22 24 Q46 1 72 22 Q85 50 31 88 Q51 50 22 24Z', cream);
    fill('M35 29 L69 24 Q78 43 39 79 Q52 51 35 29Z', '#d3c09f');
    line('M37 29 L52 34 L69 27 M54 34 L50 59', '#987558', 3);
    line('M29 21 L41 16 M42 39 L45 49', '#fff', 4);
    shape('M72 54 Q92 79 71 81 Q54 78 72 54Z', leaf, 3);
    oval(69, 70, 3, 4, lime);
  }
  function cloak() {
    shape('M32 44 Q30 7 59 11 Q86 17 82 46 L76 54 L86 82 L61 74 L28 87 L36 76 L9 78Z', '#ae8975');
    fill('M38 46 L72 39 L81 79 L58 68 L35 82 L48 56 L17 74Z', '#775467');
    shape('M39 43 Q51 12 68 29 L78 43 L64 57Z', '#3c3045', 3);
    line('M37 35 Q41 17 58 16 M33 52 L21 70', '#e5b67d', 4);
    line('M32 43 L60 55 L75 52', ink, 4);
    oval(60, 55, 7, 7, gold, 3);
  }
  function coil() {
    shape('M25 16 L77 20 L70 85 L20 81Z', iron);
    for (let y = 26; y <= 72; y += 11) {
      g.save();
      g.translate(50, y);
      shape('M-28 -8 L29 -3 Q38 5 27 10 L-28 5 Q-38 -2 -28 -8Z', '#d56e39', 3.5);
      line('M-24 -4 L-8 -2 M-1 -2 L5 -1', '#ffc378', 3);
      g.restore();
    }
    glint(76, 31, 11);
  }
  function slug() {
    g.translate(50, 50);
    g.rotate(.6);
    g.translate(-50, -50);
    shape('M32 44 Q32 13 50 7 Q68 11 68 44Z', steel);
    fill('M53 11 Q66 21 65 40 L49 40Z', iron);
    shape('M29 37 H71 V79 L67 81 L71 87 H29 L33 80 L29 78Z', gold);
    fill('M55 40 H68 V76 H55Z', bronze);
    line('M30 45 H70 M31 78 H69');
    line('M39 52 V70 M40 31 L44 20', cream, 5);
  }
  function crystal() {
    shape('M13 49 L35 39 L54 9 L69 31 L88 30 L80 69 L49 89 L24 78Z', '#3c354b');
    fill('M16 51 L36 44 L31 69Z M41 41 L54 15 L62 32Z M63 50 L85 34 L72 58Z', '#b58ced');
    fill('M39 42 L47 83 L59 36Z M71 60 L78 49 L77 68 L53 84Z', '#675389');
    line('M39 46 L47 76 M76 41 L69 54', '#e3c8ff', 3);
    glint(28, 28, 11, '#ebcfff');
  }
  function token() {
    oval(51, 53, 38, 37, bronze, 4.5);
    oval(48, 48, 36, 36, gold, 4);
    oval(48, 48, 28, 28, '#e99139', 3);
    shape('M48 24 L55 40 L73 42 L60 54 L63 71 L48 62 L32 71 L36 54 L23 42 L41 40Z', '#fff18a', 3);
    line('M18 45 Q21 27 37 20', cream, 4);
    glint(74, 24, 12);
  }

  function brain() {
    shape('M49 15 Q60 6 70 20 Q87 20 86 39 Q100 52 86 65 Q86 80 68 78 Q56 93 47 80 Q34 91 25 78 Q7 77 12 58 Q2 47 13 36 Q14 21 28 22 Q35 8 49 15Z','#d46f82');
    fill('M16 39 Q23 28 31 32 Q29 17 43 18 L47 58 L36 64 Q29 48 16 58Z M54 18 Q66 16 66 30 Q85 22 81 47 Q66 39 55 55Z','#f6a19d');
    line('M49 15 Q43 28 49 45 T47 80 M12 58 Q24 48 34 60 Q23 45 38 39 M28 22 Q34 31 26 36 M25 78 Q26 68 38 72 M70 20 Q61 26 67 38 M85 38 Q60 44 68 61 M86 65 Q68 53 60 72 M48 46 L56 40','#552f40',3.4);
    line('M31 28 Q18 26 19 39 M57 21 L61 22 M72 30 L76 32','#ffe3c0',4);
  }
  function bones() {
    shape('M21 59 L57 22 Q56 7 69 9 Q79 9 79 21 Q97 20 91 35 Q88 44 78 42 L41 77 Q44 91 29 91 Q18 91 19 79 Q7 78 8 67 Q10 57 21 59Z','#c9baa0');
    fill('M19 65 L61 23 Q62 11 70 15 L74 28 L85 26 L83 35 L74 33 L32 75 L25 75 L24 84 Q21 73 13 71Z',cream);
    line('M32 58 L59 30 M67 18 L71 23','#ffffff',4);
    line('M47 58 L45 51 L53 51 L48 44 M73 36 L78 42 M29 69 L34 72','#937353',2.5);
    glint(23,28,12);
  }
  function lungs() {
    shape('M44 11 H56 V31 L74 51 L66 58 L50 41 L34 57 L26 50 L44 30Z',silver,3.4);
    for(const side of [-1,1]){
      g.save();g.translate(50,0);g.scale(side,1);
      shape('M9 37 C12 23 22 18 29 32 Q44 58 39 79 Q38 90 27 84 L11 76 Q2 73 6 55Z','#bb5352');
      fill('M13 37 Q19 18 27 38 Q37 60 35 72 L10 66Z','#f88069');
      line('M1 37 L18 53 L23 71 M18 53 L30 48 M20 62 L13 68','#fad9ae',3);
      line('M26 33 L31 42','#ffe6bc',3);
      g.restore();
    }
    line('M45 18 H55 M45 24 H55',iron,2);
  }
  // Match the order of upgrades in game.js and itemFamilies in content.js.
  const upgrades = [core, muscle, fist, tooth, skin, boot, eye, roots, bolt, heart, clover, brain, bones, lungs];
  const families = [
    charm, spring, shield, () => shield(true), () => boot('grease'), shard, () => roots(true),
    moss, bearing, () => lens(true), magnet, pouch, stone, hide, flame, needle, () => shard(true),
    () => spring(true), () => boot('iron'), tonic, lens, fang, cloak, coil, () => tooth(true),
    () => fist(true), slug, crystal, token,
  ];
  const draw = kind === 'upgrade' ? upgrades[index] : families[index];
  g.save();
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.translate((canvas.width - size) / 2, (canvas.height - size) / 2);
  g.scale(size / 100, size / 100);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  draw?.();
  g.restore();
}
