// tracker.js
// Robust implementation: multiple cycles predicted and two-month calendars rendered.
// parsing uses Y-M-D parts to avoid timezone offsets.

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("trackerForm");
  const lastPeriodInput = document.getElementById("lastPeriod");
  const cycleInput = document.getElementById("cycleLength");
  const periodInput = document.getElementById("periodLength");
  const insights = {
    nextPeriod: document.getElementById("nextPeriod"),
    fertileWindow: document.getElementById("fertileWindow"),
    peakWindow: document.getElementById("peakWindow"),
    pmsWindow: document.getElementById("pmsWindow")
  };
  const calA = document.getElementById("calendarA");
  const calB = document.getElementById("calendarB");
  const monthLabelA = document.getElementById("monthLabelA");
  const monthLabelB = document.getElementById("monthLabelB");
  const goToday = document.getElementById("goToday");

  // helper: parse YYYY-MM-DD without timezone issues
  function parseDateInput(value) {
    if (!value) return null;
    const [y,m,d] = value.split("-").map(Number);
    return new Date(y, m-1, d);
  }
  function dateOnly(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function addDays(d, n) {
    const r = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    return r;
  }
  function isSameDay(a,b) {
    return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
  }
  function between(day, start, end) {
    return day.getTime() >= start.getTime() && day.getTime() <= end.getTime();
  }

  // compute distribution for period shading
  function periodShadeForDayIndex(dayIndex, periodLength) {
    // Assign heavy (up to 2), medium (up to 2), rest light
    const heavyCount = Math.min(2, periodLength);
    const mediumCount = Math.min(2, Math.max(0, periodLength - heavyCount));
    const lightCount = Math.max(0, periodLength - heavyCount - mediumCount);
    if (dayIndex <= heavyCount) return "period-heavy";
    if (dayIndex <= heavyCount + mediumCount) return "period-medium";
    return "period-light";
  }

  // PMS shading by distance to periodStart (closer => more intense)
  function pmsShadeForDistance(daysBeforeStart) { // daysBeforeStart: 1 means day right before period
    // We'll define: 1-2 -> intense, 3-4 -> moderate, 5 -> mild (if pms length 5)
    if (daysBeforeStart <= 2) return "pms-intense";
    if (daysBeforeStart <= 4) return "pms-moderate";
    return "pms-mild";
  }

  // Main rendering function
  function renderAll(lastPeriod, cycleLength, periodLength) {
    if (!lastPeriod) {
      alert("Please enter Last Period start date.");
      return;
    }

    // normalize
    lastPeriod = dateOnly(lastPeriod);

    // generate many cycle occurrences (past and future) so months will show shading correctly
    const occurrences = [];
    // include some cycles before and many after (k from -2 to +12)
    for (let k = -2; k <= 12; k++) {
      const cycleStart = addDays(lastPeriod, k * cycleLength);
      const periodStart = dateOnly(cycleStart);
      const periodEnd = addDays(periodStart, periodLength - 1);

      // Ovulation estimate: periodStart + (cycleLength - 14)
      const ovulation = addDays(periodStart, Math.max(0, cycleLength - 14));

      // Fertile baseline window: ovulation -4 ... ovulation +1
      const fertileStart = addDays(ovulation, -4);
      const fertileEnd = addDays(ovulation, +1);

      // Peak (most fertile) window — make ovulation ±1 day (3-day peak)
      const peakStart = addDays(ovulation, -1);
      const peakEnd = addDays(ovulation, +1);

      // Next period begins at periodStart + cycleLength
      const nextPeriod = addDays(periodStart, cycleLength);

      // PMS days: last ~5 days before next period (nextPeriod -5 ... nextPeriod -1)
      const pmsStart = addDays(nextPeriod, -5);
      const pmsEnd = addDays(nextPeriod, -1);

      // Low fertility: days after fertileEnd up to day before pmsStart (if any)
      const lowFertStart = addDays(fertileEnd, +1);
      const lowFertEnd = addDays(pmsStart, -1);

      occurrences.push({
        periodStart, periodEnd,
        ovulation, fertileStart, fertileEnd,
        peakStart, peakEnd,
        pmsStart, pmsEnd,
        lowFertStart, lowFertEnd
      });
    }

    // Determine "nextPeriodStart" as first occurrence after today that is >= lastPeriod (or lastPeriod + cycleLength)
    const today = dateOnly(new Date());
    let nextPeriodStart = null;
    for (const o of occurrences) {
      if (o.periodStart.getTime() > today.getTime()) {
        nextPeriodStart = o.periodStart;
        break;
      }
    }
    if (!nextPeriodStart) nextPeriodStart = addDays(lastPeriod, cycleLength); // fallback

    // Build insight text based on the next period occurrence
    // find the occurrence object whose periodStart equals nextPeriodStart
    const nextOcc = occurrences.find(o => isSameDay(o.periodStart, nextPeriodStart)) || occurrences[occurrences.length-1];

    insights.nextPeriod.textContent = `Next Period: ${nextOcc.periodStart.toDateString()}`;
    insights.fertileWindow.textContent = `Fertile Window: ${nextOcc.fertileStart.toDateString()} — ${nextOcc.fertileEnd.toDateString()}`;
    insights.peakWindow.textContent = `Peak (most fertile): ${nextOcc.peakStart.toDateString()} — ${nextOcc.peakEnd.toDateString()}`;
    insights.pmsWindow.textContent = `PMS (approx): ${nextOcc.pmsStart.toDateString()} — ${nextOcc.pmsEnd.toDateString()}`;

    // Decide months to render:
    // Month A = month of nextPeriodStart
    // Month B = month after Month A
    const monthA = nextPeriodStart.getMonth();
    const yearA = nextPeriodStart.getFullYear();
    const monthBDate = new Date(yearA, monthA + 1, 1);
    const monthB = monthBDate.getMonth();
    const yearB = monthBDate.getFullYear();

    monthLabelA.textContent = nextOcc.periodStart.toLocaleString("default", { month: "long", year: "numeric" });
    monthLabelB.textContent = monthBDate.toLocaleString("default", { month: "long", year: "numeric" });

    renderMonthGrid(calA, yearA, monthA, occurrences, periodLength);
    renderMonthGrid(calB, yearB, monthB, occurrences, periodLength);
  }

  // Render a single month grid into container
  function renderMonthGrid(container, year, month, occurrences, periodLength) {
    container.innerHTML = "";

    const firstOfMonth = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startWeekday = firstOfMonth.getDay();

    // fill leading blanks
    for (let i = 0; i < startWeekday; i++) {
      const blank = document.createElement("div");
      blank.className = "cell";
      blank.style.background = "transparent";
      container.appendChild(blank);
    }

    // for each day of month
    for (let d = 1; d <= daysInMonth; d++) {
      const dayDate = new Date(year, month, d);
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.textContent = d;

      // determine class by scanning occurrences with priority:
      // 1) Period (with heavy/medium/light)
      // 2) Peak (most fertile)
      // 3) Fertile
      // 4) PMS (intense/moderate/mild)
      // 5) Low fertility
      // First match sets the class and we break.

      let assigned = false;

      for (const occ of occurrences) {
        // Period?
        if (between(dayDate, occ.periodStart, occ.periodEnd)) {
          const dayIdx = Math.round((dayDate - occ.periodStart) / (1000 * 60 * 60 * 24)) + 1; // 1-based
          const shade = periodShadeForDayIndex(dayIdx, periodLength);
          cell.classList.add(shade);
          assigned = true;
          break;
        }

        // Peak?
        if (between(dayDate, occ.peakStart, occ.peakEnd)) {
          cell.classList.add("peak");
          assigned = true;
          break;
        }

        // Fertile?
        if (between(dayDate, occ.fertileStart, occ.fertileEnd)) {
          cell.classList.add("fertile");
          assigned = true;
          break;
        }

        // PMS?
        if (between(dayDate, occ.pmsStart, occ.pmsEnd)) {
          // compute distance to next period start (daysBeforeStart)
          const daysBeforeStart = Math.round((occ.periodStart - dayDate) / (1000 * 60 * 60 * 24));
          // daysBeforeStart will be negative if dayDate is before periodStart; we want positive 1..5
          const positiveBefore = Math.abs(daysBeforeStart);
          const shade = pmsShadeForDistance(positiveBefore);
          cell.classList.add(shade);
          assigned = true;
          break;
        }

        // Low fertility?
        if (occ.lowFertStart && occ.lowFertEnd && between(dayDate, occ.lowFertStart, occ.lowFertEnd)) {
          cell.classList.add("lowfert");
          assigned = true;
          break;
        }
      }

      // Accessible tooltip for the state
      if (cell.classList.length > 1) {
        cell.setAttribute("title", cell.classList[1].replace(/-/g, " "));
      } else {
        cell.setAttribute("title", d.toString());
      }

      container.appendChild(cell);
    }
  }

  // form submit
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const lp = parseDateInput(lastPeriodInput.value);
    if (!lp) { alert("Pick your last period start date."); return; }
    const cycleLen = parseInt(cycleInput.value, 10);
    const periodLen = parseInt(periodInput.value, 10);
    if (isNaN(cycleLen) || cycleLen < 18 || cycleLen > 60) return alert("Enter a realistic cycle length (18–60).");
    if (isNaN(periodLen) || periodLen < 1 || periodLen > 14) return alert("Enter a realistic period length (1–14).");
    renderAll(lp, cycleLen, periodLen);
  });

  goToday.addEventListener("click", () => {
    // if calendars already rendered using last values, re-render to show same months; otherwise no-op
    const lp = parseDateInput(lastPeriodInput.value);
    if (!lp) return alert("Please calculate first to see calendars.");
    const cycleLen = parseInt(cycleInput.value, 10);
    const periodLen = parseInt(periodInput.value, 10);
    renderAll(lp, cycleLen, periodLen);
  });

  // friendly demo initial state (no shading) — do not auto-run predictions
});

const symptomForm = document.getElementById("symptomForm");
const symptomSuggestions = document.getElementById("symptomSuggestions");

const symptomProducts = {
  tired: [
    { name: "Relaxing Bath", img: "images/bath.png", link: "#" },
    { name: "Hydrating Drink", img: "images/water.png", link: "#" }
  ],
  cramps: [
    { name: "Coochie Oil", img: "images/coochie-oil.png", link: "#" },
    { name: "Warm Compress", img: "images/heat-pad.png", link: "#" }
  ],
  itching: [
    { name: "Infection Flusher Set", img: "images/infection-flusher.png", link: "#" }
  ],
  bloating: [
    { name: "Gentle Movement", img: "images/walking.png", link: "#" },
    { name: "Light Foods", img: "images/light-food.png", link: "#" }
  ],
  dryness: [
    { name: "Smooth Coochie Serum", img: "images/coochie-serum.png", link: "#" }
  ]
};

symptomForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const checked = [...document.querySelectorAll('input[name="symptom"]:checked')].map(el => el.value);
  if (!checked.length) {
    symptomSuggestions.innerHTML = "<p>Please select at least one symptom.</p>";
    return;
  }

  // Flatten all products for all selected symptoms
  const results = checked.flatMap(sym => symptomProducts[sym] || []);

  // Render product cards
  symptomSuggestions.innerHTML = results.map(prod => `
    <div class="symptom-product-card">
      <img src="${prod.img}" alt="${prod.name}">
      <h4>${prod.name}</h4>
      <a href="${prod.link}" target="_blank" class="buy-btn">Shop Now</a>
    </div>
  `).join("");
});


const wheel = document.getElementById("wheel");
const ctx = wheel.getContext("2d");
const spinBtn = document.getElementById("spinBtn");
const prizePopup = document.getElementById("prize-popup");
const prizeImage = document.getElementById("prize-image");
const prizeText = document.getElementById("prize-text");
const closePopup = document.getElementById("closePopup");

const segments = [
  { name: "Coochie Wash", img: "3BE0E5D3-5D13-4405-8B08-F0509041CB30.png", text: "Feeling fresh down there? Try our Coochie Wash!" },
  { name: "Boric Acid Set", img: "6CD6F7BF-E7B1-4201-B8DD-E23B57274757.png", text: "Itching or irritation? Get our Infection Flusher Set." },
  { name: "Probiotics", img: "probiotics.jpg", text: "Maintain balance after your period with our probiotics." },
  { name: "Cranberry Gummies", img: "93B0E677-5909-4C9D-8BBD-7B479A369376.png", text: "Support urinary tract health with our Cranberry Gummies." },
  { name: "Toilet Seat Spray", img: "toilet-spray.jpg", text: "Stay worry-free outside with our Toilet Seat Spray." },
  { name: "Coochie Oil", img: "IMG-9355.jpeg", text: "For extra softness, try our Coochie Oil." }
];

const segmentCount = segments.length;
const segmentAngle = 360 / segmentCount;
let rotation = 0;
let spinning = false;

// Draw wheel
function drawWheel() {
  ctx.clearRect(0, 0, wheel.width, wheel.height);
  for (let i = 0; i < segmentCount; i++) {
    ctx.beginPath();
    ctx.moveTo(200, 200);
    ctx.arc(200, 200, 200,
      (i * segmentAngle + rotation) * Math.PI/180,
      ((i + 1) * segmentAngle + rotation) * Math.PI/180
    );
    ctx.fillStyle = i % 2 === 0 ? "#ec407a" : "#f48fb1";
    ctx.fill();
    ctx.save();
    ctx.translate(200, 200);
    ctx.rotate(((i + 0.5) * segmentAngle + rotation) * Math.PI/180);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "right";
    ctx.font = "bold 14px Poppins";
    ctx.fillText(segments[i].name, 180, 5);
    ctx.restore();
  }
}

// Spin button
spinBtn.addEventListener("click", () => {
  if (spinning) return;
  spinning = true;

  const spins = Math.floor(Math.random() * 5) + 5; // 5-9 full spins
  const prizeIndex = Math.floor(Math.random() * segmentCount);
  const finalRotation = 360 * spins + prizeIndex * segmentAngle + segmentAngle/2;

  const duration = 3000; // spin duration in ms
  const start = performance.now();

  function animate(time) {
    let elapsed = time - start;
    let progress = Math.min(elapsed / duration, 1);
    rotation = finalRotation * easeOutCubic(progress);
    drawWheel();
    if (progress < 1) {
      requestAnimationFrame(animate);
    } else {
      spinning = false;
      const prize = segments[prizeIndex];
      prizeImage.src = prize.img;
      prizeText.textContent = prize.text;
      prizePopup.classList.add("show");

      // Confetti
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  }
  requestAnimationFrame(animate);
});

// Close popup
closePopup.addEventListener("click", () => {
  prizePopup.classList.remove("show");
});

// easing
function easeOutCubic(t) { return 1 - Math.pow(1-t, 3); }

// initial draw
drawWheel();




// game
/* ---------- Coochie Care Quiz JS (ccq-) ---------- */
/* Requires: canvas-confetti CDN before this script:
   <script src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js"></script>
*/

(function(){
  // ---------- 100-question pool (first 3 easier, then increasing difficulty) ----------
  const CCQ_POOL = [
    // 1-3: easier
    { q: "Which tea is commonly used to ease menstrual cramps?", options: ["Chamomile", "Green tea", "Black tea", "Oolong"], answer: 0 },
    { q: "Which fabric is best for everyday underwear to stay breathable?", options: ["Cotton", "Polyester", "Nylon", "Satin"], answer: 0 },
    { q: "A common sign of adequate hydration is:", options: ["Dark urine", "Clear/light urine", "Dry mouth only", "Sudden hunger"], answer: 1 },

    // 4-100: more technical / varied (sample questions across hygiene, anatomy, nutrition, products, care)
    { q: "Typical pH range considered healthy for the vagina is:", options:["3.8–4.5","5.5–6.5","6.8–7.4","7.5–8.5"], answer: 0 },
    { q: "Ovulation typically occurs how many days before the next period?", options:["~14 days","~7 days","~21 days","~3 days"], answer: 0 },
    { q: "Which vitamin helps collagen production and supports skin health?", options:["Vitamin C","Vitamin K","Vitamin B12","Vitamin D"], answer: 0 },
    { q: "Which food is a natural source of probiotics beneficial to intimate health?", options:["Yogurt","White rice","Red meat","Potato"], answer: 0 },
    { q: "A tampon should be changed at least every:", options:["8 hours","24 hours","2 hours","12 hours"], answer: 0 },
    { q: "Which ingredient is generally used as a gentle exfoliant for face/body?", options:["Salicylic acid","Bleach","Mercury","Lead"], answer: 0 },
    { q: "Which practice is recommended after workouts to reduce infection risk?", options:["Shower + change underwear","Stay in sweaty clothes","Use heavy perfume","Wear tight plastic pants"], answer: 0 },
    { q: "Which of these is not recommended to use internally for feminine cleansing?", options:["Douching","Warm water cleansing","External mild wash","Change pads"], answer: 0 },
    { q: "Which mineral supports menstrual iron levels?", options:["Iron","Sodium","Chloride","Lead"], answer: 0 },
    { q: "Which of these helps reduce menstrual bloating?", options:["Hydration and reduced salt","High-sodium snacks","No water","Excess caffeine"], answer: 0 },
    { q: "A common probiotic genus used for vaginal health is:", options:["Lactobacillus","Escherichia","Clostridium","Staphylococcus"], answer: 0 },
    { q: "Which acid is commonly used in skincare to exfoliate dead skin?", options:["Glycolic acid","Hydrochloric acid","Sulfuric acid","Nitric acid"], answer: 0 },
    { q: "Which habit can help lower risk of yeast infections?", options:["Avoid scented soaps in intimate area","Use scented wipes inside","Douching regularly","Sleeping in sweaty underwear"], answer: 0 },
    { q: "Which is a common sign to see a clinician rather than self-care?", options:["Strong unusual odor with pain","Mild normal period cramps","Minor mood swings","Usual discharge during cycle"], answer: 0 },
    { q: "Which supplement is often recommended to support overall gut & vaginal microbiota?", options:["Probiotics","Vitamin A","Excess iron","High sugar"], answer: 0 },
    { q: "Which ingredient is typically avoided in intimate washes due to irritation risk?", options:["Fragrance (parfum)","Water","Glycerin","Aloe vera"], answer: 0 },
    { q: "For recovery after period, which product can help soothe irritation externally?", options:["Boric acid (as directed)","Household bleach","Motor oil","Alcohol"], answer: 0 },
    { q: "Which sign suggests a UTI and needs medical care?", options:["Burning urination & urgency","Mild period-like cramps","Small white spots on skin","Normal menstrual bleeding"], answer: 0 },
    { q: "Which action reduces risk of urinary infections?", options:["Urinate after sex","Hold urine for long","Douching","Using strong scented soap"], answer: 0 },
    { q: "Which food is rich in omega-3s and may help cramps/inflammation?", options:["Fatty fish (salmon)","White bread","Sugary soda","Potato chips"], answer: 0 },
    { q: "Which product is best stored in cool, dry place to maintain efficacy?", options:["Topical oil/serum","Opened bread","Wet wipes in sun","Unsealed lotion in heat"], answer: 0 },
    { q: "Which practice is best when using tampons to reduce TSS risk?", options:["Use lowest absorbency needed & change regularly","Use highest absorbency always","Leave for >24h","Double-up tampons"], answer: 0 },
    { q: "Which nutrient supports collagen & skin repair after micro-tears?", options:["Protein","Candy","Alcohol","Soda"], answer: 0 },
    { q: "Which of these is an effect of using strong scented intimate products?", options:["Irritation & pH disruption","Improved internal microbiome","Stronger immunity","Less odor long-term"], answer: 0 },
    { q: "Which is a non-invasive way to help reduce cramps?", options:["Heat pack on lower abdomen","Hitting the abdomen","Crash dieting","Excess caffeine"], answer: 0 },
    { q: "For intimate comfort during period, a gentle oil used externally on pad can help with:", options:["Comfort/softness not internal cleansing","Internal cleansing","Replacing period flow","Sterilizing tissues"], answer: 0 },
    { q: "Which is a recommended practice for intimate hygiene after swimming?", options:["Rinse off and change wet swimwear","Keep swimwear on all day","Douse with perfume","Use bleach rinse"], answer: 0 },
    { q: "Which type of underwear is best for overnight breathability?", options:["Cotton","Plastic-lined","All-synthetic","Metallic fabrics"], answer: 0 },
    { q: "Which product is specifically formulated to help restore vaginal pH post-treatment?", options:["pH-balancing probiotic or soak (as directed)","Household cleaner","Toothpaste","Sunscreen"], answer: 0 },
    { q: "Which habit supports vaginal microbiome health?", options:["Avoid unnecessary antibiotics & use probiotics when recommended","Regular douching","Frequent scented product use","Excessive sugar intake"], answer: 0 },
    { q: "Which of these is true about ovulation spotting?", options:["It can be a light spotting for some around ovulation","It always means pregnancy","It never happens","It is due to tooth decay"], answer: 0 },
    { q: "Which test is used for routine cervical screening?", options:["Pap smear (or HPV testing)","Urine culture","Blood sugar test","Allergy test"], answer: 0 },
    { q: "Which nutrient helps with iron absorption from plant sources?", options:["Vitamin C","Calcium","Zinc in excess","Salt"], answer: 0 },
    { q: "Which hygiene step is recommended after toilet use to minimize infection risk?", options:["Wipe front-to-back","Wipe back-to-front","Use scented wipes internally","No washing"], answer: 0 },
    { q: "Which is an appropriate product to treat mild yeast infection at home (when indicated)?", options:["OTC antifungal suppositories or creams (follow directions)","Household bleach","Antibiotics without Rx","Rubbing alcohol"], answer: 0 },
    { q: "Which oil is often used in topical massage for skin hydration (external only)?", options:["Coconut oil","Motor oil","Kerosene","Cooking oil residue"], answer: 0 },
    { q: "Which is a safe daily skincare approach for intimate area (external)?", options:["Gentle, unscented cleanser + water","Harsh antibacterial soap every day","Direct insertion of soap internally","Strong perfumes"], answer: 0 },
    { q: "Which of these is recommended during menstruation for comfort?", options:["Warm baths and gentle movement","Excessive heavy lifting","Cold showers to cause constriction","Tight synthetic underwear all day"], answer: 0 },
    { q: "Which condition may need urgent care if accompanied by fever and severe pain?", options:["Pelvic inflammatory disease or severe infection","Mild PMS","Routine discharge","Normal menstruation"], answer: 0 },
    { q: "Which habit supports healthy microbiome after antibiotics?", options:["Use of recommended probiotics","Douche to remove bacteria","Stop eating fruits","Avoid all liquids"], answer: 0 },
    { q: "Which food is most associated with probiotic support?", options:["Fermented foods like yogurt and kefir","Plain potato chips","Sugary candies","Soft drinks"], answer: 0 },
    { q: "Which practice helps reduce odor issues long term?", options:["Good hygiene and cotton underwear","Using strong perfumes daily inside area","Avoiding all water","Using household chemicals"], answer: 0 },
    { q: "Which topical ingredient is good for mild skin hydration?", options:["Hyaluronic acid (topical)","Bleach","Automotive grease","Baking soda paste inside"], answer: 0 },
    { q: "Which product should not be used internally inside the vagina?", options:["Toilet paper soaked in chemicals","Doctor-prescribed medications when indicated are OK","Medical devices under supervision","Vaginally administered Rx as prescribed"], answer: 0 },
    { q: "Which is commonly recommended before sex to reduce infection risk?", options:["Good hygiene and urination afterwards","Avoid any washing","Use perfume inside","Share unclean towels"], answer: 0 },
    { q: "Which lifestyle factor helps cycle regularity for many people?", options:["Good sleep, reduced stress, balanced diet","Skipping meals and chronic stress","Excessive alcohol every day","Irregular sleep patterns"], answer: 0 },
    { q: "Which method is recommended to manage PMS mood swings?", options:["Lifestyle adjustments, rest, and talking to provider","Isolation and overuse of alcohol","Ignoring symptoms","Using harsh stimulants"], answer: 0 },
    { q: "Which hydrating ingredient is commonly used in serums for moisture (external)?", options:["Hyaluronic acid","Chromium","Lead compounds","Hydrochloric acid"], answer: 0 },
    { q: "Which is true about boric acid suppositories (use under guidance)?", options:["Used in some recurrent conditions under guidance","Safe to use without any instruction always","A food supplement","A perfume"], answer: 0 },
    { q: "Which sign indicates you should see a clinician about discharge?", options:["Unusual color, strong odor, or pain","Slight usual discharge during cycle","Clear watery discharge on ovulation days","Mild physiological smell"], answer: 0 },
    { q: "Which contraception method also reduces menstrual flow and cramps for many?", options:["Hormonal IUD or combined hormonal contraceptives (consult provider)","No method","Using strong scents","Exercise alone"], answer: 0 },
    { q: "Which is a safe general tip for intimate skin irritation?", options:["Stop the irritating product and use gentle products","Apply household bleach","Use perfume sprays internally","Use strong exfoliants inside"], answer: 0 },
    { q: "Which substance is widely recommended to avoid using in the intimate area due to irritation risk?", options:["Perfumed soaps and wipes","Water","Medical-grade saline","Mild unscented cleansers"], answer: 0 },
    { q: "Which nutrient plays a role in hormone production and balance?", options:["Healthy fats such as omega-3s","High refined sugar","Trans fats only","Excessive sodium"], answer: 0 },
    { q: "Which habit supports postpartum pelvic recovery (general)?", options:["Gentle pelvic floor exercises and follow up with provider","Heavy lifting right away","No rest at all","High-impact intense workouts immediately"], answer: 0 },
    { q: "Which common OTC product is used for supportive urinary health?", options:["Cranberry supplements","Soda","Bleach","Strict fasting"], answer: 0 },
    { q: "Which sign suggests yeast infection rather than bacterial infection commonly?", options:["Thick white cottage-cheese like discharge","Very watery clear discharge only","No symptoms at all","Gum bleeding"], answer: 0 },
    { q: "Which is a recommended approach to reduce acne around intimate areas (general)?", options:["Gentle cleansing and avoid harsh scrubs","Excessive exfoliation","Use industrial cleaners","Ignore and scrub hard"], answer: 0 },
    { q: "Which enzyme in probiotic yogurt helps maintain gut & urogenital health for some people?", options:["Live cultures such as Lactobacillus strains","Hydrochloric enzyme","Motor oil","Fungal contaminants"], answer: 0 },
    { q: "Which is a common, safe self-care step for tampon users?", options:["Use correct absorbency and change regularly","Use more absorbent than needed all day","Leave tampons over 24 hours","Use two tampons at once"], answer: 0 },
    { q: "Which herbal remedy is often suggested for PMS symptom relief by some users (consult provider)?", options:["Chamomile or ginger for cramps","Toxic herbs","Unknown industrial solvents","Bleach soak"], answer: 0 },
    { q: "Which scent-free product type is usually less irritating for intimate area?", options:["Unscented gentle wash","Strong perfumed wash","Alcohol-based sprays","Bleach solutions"], answer: 0 },
    { q: "Which one is true about vaginal microbiome after antibiotics?", options:["Antibiotics can disrupt microbiome; probiotics may help restore","Antibiotics only help microbiome","No effect","They sterilize forever"], answer: 0 },
    { q: "Which step helps when using pads to avoid chafing during exercise?", options:["Change regularly and wear breathable cotton underwear","Wear plastic pants","Avoid changing","Use scented pads only"], answer: 0 },
    { q: "Which is a commonly recommended lubricant base for sensitive skin (external)?", options:["Water-based (sensitive formula)","Strong oil-based solvent","Perfume alcohol","Household dish soap"], answer: 0 },
    { q: "Which factor commonly influences cycle irregularities that may need evaluation?", options:["Major weight changes, stress, or thyroid issues","Wearing tight jeans","Brushing teeth differently","Listening to music"], answer: 0 },
    { q: "Which method helps track ovulation for conception planning (one method)?", options:["LH urine tests (ovulation kits) + calendar","Guessing randomly","Counting only from memory always","Relying solely on moods"], answer: 0 },
    { q: "Which is a sign of dehydration rather than normal physiological change?", options:["Very dark urine and low urine output","Slight thirst","Light urine after lots of water","Normal sweat"], answer: 0 },
    { q: "Which is a gentle way to soothe skin irritation externally after shaving?", options:["Use a soothing unscented moisturizer or aloe vera","Apply bleach","Use strong alcohol","Use harsh acids"], answer: 0 },
    { q: "Which factor can increase risk of bacterial vaginosis?", options:["Douching and unprotected new sexual partners (among others)","Drinking water","Wearing cotton underwear","Regular bathing with water"], answer: 0 },
    { q: "Which is a safe practice to remove product residue from area after use?", options:["Rinse gently with water and pat dry","Rinse with harsh chemicals","Use rubbing alcohol internally","Use scented wipes internally"], answer: 0 },
    { q: "Which is generally true about PMS and exercise?", options:["Moderate exercise often helps reduce symptoms for many","Exercise always worsens PMS","Exercise has no effect ever","Only heavy exercise helps"], answer: 0 },
    { q: "Which of these is true about intimate probiotics vs oral probiotics?", options:["Some probiotics are formulated specifically for vaginal strains; consult sources","All probiotics are identical","Only oral probiotics work","Probiotics are always harmful"], answer: 0 },
    { q: "Which of these is typical advice when trying a new product on intimate skin?", options:["Patch test on a small external area first","Use it everywhere immediately","Never test","Use household chemicals instead"], answer: 0 },
    { q: "Which dietary component may worsen yeast infections for susceptible people?", options:["High sugar diets can be associated with more yeast growth","Plain water","Plain vegetables only","Low-caloric diets always"], answer: 0 },
    { q: "Which is a commonly recommended first action for unexplained strong odor with pain?", options:["Consult a healthcare provider","Ignore it","Use strong perfume","Double the washing with scented soap"], answer: 0 },
    { q: "Which is true about biodegradable period products?", options:["Some are better for environment but check absorbency and comfort","They are always perfect for everyone","They are always harmful","They dissolve quickly in body"], answer: 0 },
    { q: "Which ingredient can be used topically to help gentle hydration of skin? (external)", options:["Glycerin or hyaluronic acid (topical)","Bleach","Salt water soak","Paint thinner"], answer: 0 },
    { q: "Which lifestyle habit improves hormone balance over time for many users?", options:["Good sleep and stress management","Extreme calorie restriction","Random crash diets","High-sugar bingeing"], answer: 0 },
    { q: "Which is a practical way to remember to change sanitary items during your day?", options:["Set periodic reminders or use a routine schedule","Never change","Change only at night","Ignore changes"], answer: 0 },
    { q: "Which of the following is NOT safe to put inside the vagina?", options:["Household cleaning products","Medically-approved products when directed","Physician-prescribed suppositories when directed","Medical devices under supervision"], answer: 0 },
    { q: "Which sign suggests you might be entering menopause (common symptom)?", options:["Irregular periods and hot flashes in some age groups","Period always regular forever","No bodily change ever","Growing hair on palms"], answer: 0 },
    { q: "Which test commonly screens for sexually transmitted infections (one method)?", options:["Clinic-provided STI tests (urine/blood/swab)","Guessing","Home clairvoyance","Listening to music"], answer: 0 },
    { q: "Which is an evidence-based method to reduce dysmenorrhea (period pain) for many?", options:["NSAIDs (as recommended) and heat therapy","Bleach ingestion","Extreme fasting","Excess alcohol"], answer: 0 },
    { q: "Which is a common supportive product after heavy exercise to refresh intimate area (external)?", options:["Clean dry clothes and gentle wash","Perfume spray internally","Scented wipe internally","No change"], answer: 0 },
    { q: "Which is recommended to manage occasional yeast infections (general advice)?", options:["Speak to provider for appropriate antifungal treatment","Self-insert wrong household chemicals","Use any antibiotic","Ignore severe symptoms"], answer: 0 },
    { q: "Which is true about using OTC feminine products labeled 'unscented' vs 'fragrance-free'?", options:["Fragrance-free is usually best to avoid extra chemicals","All labeled identical","Unscented always means no chemicals","They are all identical"], answer: 0 },
    { q: "Which approach is safe for maintaining intimate area skin barrier?", options:["Avoid over-exfoliation and harsh scrubs","Over-exfoliate daily","Use abrasive cleaners","Use industrial solvents"], answer: 0 },
    { q: "Which behavior reduces risk of irritation from pads/tampons?", options:["Change regularly & choose breathable fabrics","Leave for long periods","Use unnecessarily scented products","Use unclean hands"], answer: 0 },
    { q: "Which is an example of a medical check you should do periodically?", options:["Cervical screening (Pap/HPV) as recommended by guidelines","Self-diagnose severe infections","Ignore unusual symptoms","Use home bleach tests"], answer: 0 }
  ]; // END CCQ_POOL

  // ---------- Constants & DOM ----------
  const DAILY_Q_COUNT = 10;
  const MAX_WRONG_ALLOWED = 2; // 3 wrong means failure (>=3)
  const COIN_PER_CORRECT = 0.2;
  const STORAGE_PREFIX = 'ccq_';

  // DOM elems
  const startBtn = document.getElementById('ccq-start-btn');
  const startScreen = document.getElementById('ccq-start-screen');
  const quizScreen = document.getElementById('ccq-quiz-screen');
  const resultScreen = document.getElementById('ccq-result-screen');

  const qEl = document.getElementById('ccq-question');
  const optionsEl = document.getElementById('ccq-options');
  const counterEl = document.getElementById('ccq-current');
  const msgEl = document.getElementById('ccq-msg');
  const nextWrap = document.getElementById('ccq-next-wrap');
  const nextBtn = document.getElementById('ccq-next');
  const scoreValEl = document.getElementById('ccq-coins-val');
  const streakValEl = document.getElementById('ccq-streak-val');
  const progressFill = document.getElementById('ccq-progress-fill');

  const resultTitle = document.getElementById('ccq-result-title');
  const resultText = document.getElementById('ccq-result-text');
  const reviewEl = document.getElementById('ccq-review');
  const closeBtn = document.getElementById('ccq-close');

  const confettiCanvas = document.getElementById('ccq-confetti-canvas');

  // ---------- State ----------
  let todaySetKey = STORAGE_PREFIX + 'lastPlayed';
  let totalCoinsKey = STORAGE_PREFIX + 'totalCoins';
  let streakKey = STORAGE_PREFIX + 'streak';
  let quizState = {
    indices: [], // chosen question indices
    current: 0,
    correctCount: 0,
    wrongCount: 0,
    todaysCorrectList: [], // store boolean per Q
    todaysMisses: [] // objects with {q, chosen, correctIndex}
  };

  // ---------- Helpers ----------
  function getLocalFloat(key, defaultVal) {
    const v = localStorage.getItem(key);
    return v ? parseFloat(v) : defaultVal;
  }
  function setLocal(key, val) { localStorage.setItem(key, val); }

  function formatFloatOne(v) {
    return parseFloat(v).toFixed(1);
  }

  function isSameDayISO(aISO) {
    if (!aISO) return false;
    const d = new Date(aISO);
    const today = new Date();
    return d.getFullYear() === today.getFullYear() &&
           d.getMonth() === today.getMonth() &&
           d.getDate() === today.getDate();
  }

  // confetti helpers (small burst or big celebration)
  function confettiBurstSmall() {
    if (window.confetti) {
      confetti({ particleCount: 40, spread: 60, origin: { y: 0.6 } });
    }
  }
  function confettiBurstBig() {
    if (window.confetti) {
      confetti({ particleCount: 200, spread: 120, origin: { y: 0.5 } });
      confetti({ particleCount: 120, spread: 180, origin: { y: 0.2 } });
    }
  }

  // shuffle array copy
  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i=a.length-1;i>0;i--) {
      const j = Math.floor(Math.random()*(i+1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // choose N random distinct indices from pool
  function chooseRandomIndices(poolLen, n) {
    const arr = Array.from({length: poolLen}, (_,i)=>i);
    const shuffled = shuffleArray(arr);
    return shuffled.slice(0, n);
  }

  // update UI stats
  function updateStatsDisplay() {
    const totalCoins = getLocalFloat(totalCoinsKey, 0);
    scoreValEl.textContent = formatFloatOne(totalCoins);
    const streak = parseInt(localStorage.getItem(streakKey) || '0', 10);
    streakValEl.textContent = streak;
    // progress toward 1000 used as percent for fill (clamped)
    const pct = Math.min((totalCoins / 1000) * 100, 100);
    progressFill.style.width = pct + '%';
  }

  // ---------- Quiz flow ----------
  function startDayQuiz() {
    // check lastPlayed to enforce once-per-day
    const last = localStorage.getItem(todaySetKey);
    if (isSameDayISO(last)) {
      // already played today
      showMessage("You already played today — come back tomorrow to keep stacking coins! 💕");
      startScreen.style.display = 'none';
      // optional: show result or blocked UI
      return;
    }

    // prepare quiz state
    const poolLen = CCQ_POOL.length;
    const indices = chooseRandomIndices(poolLen, DAILY_Q_COUNT);
    quizState.indices = indices;
    quizState.current = 0;
    quizState.correctCount = 0;
    quizState.wrongCount = 0;
    quizState.todaysCorrectList = [];
    quizState.todaysMisses = [];
    // update UI
    startScreen.classList.add('hidden');
    resultScreen.classList.add('hidden');
    quizScreen.classList.remove('hidden');
    msgEl.textContent = '';
    nextWrap.style.display = 'none';
    renderQuestion();
  }

  function renderQuestion() {
    const curIdx = quizState.indices[quizState.current];
    const qObj = CCQ_POOL[curIdx];
    counterEl.textContent = (quizState.current+1);
    qEl.textContent = qObj.q;
    optionsEl.innerHTML = '';
    // create option buttons
    qObj.options.forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.textContent = opt;
      btn.setAttribute('data-i', i);
      btn.className = 'ccq-option';
      btn.onclick = () => handleAnswerClick(i, btn);
      optionsEl.appendChild(btn);
    });
    // hide next
    nextWrap.style.display = 'none';
    msgEl.textContent = '';
  }

  function handleAnswerClick(selectedIndex, btnEl) {
    // prevent double clicks
    const buttons = optionsEl.querySelectorAll('button');
    buttons.forEach(b => b.disabled = true);

    const curIdx = quizState.indices[quizState.current];
    const qObj = CCQ_POOL[curIdx];
    const correctIndex = qObj.answer;

    if (selectedIndex === correctIndex) {
      // correct
      // small confetti burst
      confettiBurstSmall();
      quizState.correctCount++;
      quizState.todaysCorrectList.push(true);
      // color button green
      btnEl.classList.add('ccq-correct');
    } else {
      // wrong
      quizState.wrongCount++;
      quizState.todaysCorrectList.push(false);
      quizState.todaysMisses.push({
        q: qObj.q,
        chosen: qObj.options[selectedIndex],
        correct: qObj.options[correctIndex]
      });
      // mark chosen red and also highlight correct one green
      btnEl.classList.add('ccq-wrong');
      const buttons = optionsEl.querySelectorAll('button');
      buttons.forEach(b => {
        const idx = parseInt(b.getAttribute('data-i'), 10);
        if (idx === correctIndex) b.classList.add('ccq-correct');
      });
    }

    // if wrong number exceeds allowed -> immediate fail
    if (quizState.wrongCount > MAX_WRONG_ALLOWED) {
      // show fail after brief pause
      setTimeout(() => endQuiz(false), 900);
      return;
    }

    // auto-advance after short delay so user sees color
    setTimeout(() => {
      quizState.current++;
      if (quizState.current < DAILY_Q_COUNT) {
        renderQuestion();
      } else {
        // end normally
        endQuiz(true);
      }
    }, 900);
  }

  function endQuiz(normalEnd) {
    // compute success/fail
    const failed = quizState.wrongCount > MAX_WRONG_ALLOWED;
    // if failed -> no coins for today (explicit)
    let earned = 0;
    if (!failed) {
      earned = quizState.correctCount * COIN_PER_CORRECT;
    } else {
      earned = 0;
    }

    // update persistent totals if not failed
    let total = getLocalFloat(totalCoinsKey, 0);
    if (!failed) {
      total = parseFloat((total + earned).toFixed(1)); // keep one decimal
      setLocal(totalCoinsKey, total);
      // update streak logic: if they played today, increment streak; if failed, still considered played? We'll increment only on success.
      // We'll increment streak if not failed
      let streak = parseInt(localStorage.getItem(streakKey) || '0', 10);
      if (!failed) {
        streak = streak + 1;
        localStorage.setItem(streakKey, streak);
      } else {
        // reset streak on fail
        localStorage.setItem(streakKey, 0);
      }
    } else {
      // failure: reset streak
      localStorage.setItem(streakKey, 0);
    }

    // mark lastPlayed date always so they can't reattempt same day
    localStorage.setItem(todaySetKey, new Date().toISOString());

    // prepare result screen content
    quizScreen.classList.add('hidden');
    resultScreen.classList.remove('hidden');

    if (failed) {
      resultTitle.textContent = "Come back tomorrow sis 💅🏽";
      resultText.textContent = "You missed 3 questions — no reward today. Practice makes glow!";
      reviewEl.innerHTML = `<p style="color:#b02a5b;font-weight:700">Missed too many questions. Rest, study, slay tomorrow.</p>`;
    } else {
      // success path: show earned and missed review
      if (quizState.correctCount === DAILY_Q_COUNT) {
        resultTitle.textContent = "Excellent! Queen 👑";
        resultText.textContent = `Perfect 10/10 — you earned ${earned.toFixed(1)} coins today!`;
        // big confetti
        setTimeout(() => confettiBurstBig(), 200);
      } else {
        resultTitle.textContent = "Nice work! ✨";
        resultText.textContent = `You got ${quizState.correctCount}/10 correct — earned ${earned.toFixed(1)} coins.`;
      }

      // show missed questions (if any)
      if (quizState.todaysMisses.length) {
        reviewEl.innerHTML = '<strong>Missed questions & correct answers:</strong><ul>';
        quizState.todaysMisses.forEach(m => {
          reviewEl.innerHTML += `<li><strong>Q:</strong> ${escapeHtml(m.q)}<br><strong>Your answer:</strong> ${escapeHtml(m.chosen)}<br><strong>Correct:</strong> ${escapeHtml(m.correct)}</li><hr>`;
        });
        reviewEl.innerHTML += '</ul>';
      } else {
        reviewEl.innerHTML = '<p style="color:#2e7d32;font-weight:700">No misses — you nailed it!</p>';
      }
    }

    // update UI stats now
    updateStatsDisplay();
  }

  // small helper to escape HTML in review text
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
  }

  // show a simple message in start screen or status
  function showMessage(txt) {
    document.getElementById('ccq-msg').textContent = txt;
  }

  // ---------- events ----------
  startBtn.addEventListener('click', () => {
    // check lastPlayed
    const last = localStorage.getItem(todaySetKey);
    if (isSameDayISO(last)) {
      // they've played already - show result or note
      // Show small modal: you already played
      alert('You already played today — come back tomorrow for more coins!');
      return;
    }
    startDayQuiz();
  });

  nextBtn.addEventListener('click', () => {
    // manual next (if needed) - but flow auto advances; keep for safety
    if (quizState.current < DAILY_Q_COUNT - 1) {
      quizState.current++;
      renderQuestion();
    } else {
      endQuiz(true);
    }
  });

  closeBtn.addEventListener('click', () => {
    resultScreen.classList.add('hidden');
    startScreen.classList.remove('hidden');
    updateStatsDisplay();
  });

  // initialize on page load
  function init() {
    // seed local storage defaults
    if (!localStorage.getItem(totalCoinsKey)) setLocal(totalCoinsKey, 0.0);
    if (!localStorage.getItem(streakKey)) localStorage.setItem(streakKey, '0');

    updateStatsDisplay();

    // If already played today, disable start and show small note
    const last = localStorage.getItem(todaySetKey);
    if (isSameDayISO(last)) {
      // disable start button and show played msg
      startBtn.textContent = "Already played today";
      startBtn.disabled = true;
      startBtn.classList.add('ccq-btn-outline');
      document.getElementById('ccq-start-screen').querySelector('.ccq-note').textContent = "You already took today's quiz — come back tomorrow!";
    } else {
      startBtn.disabled = false;
      startBtn.textContent = "Start Today’s Quiz";
    }
  }

  // run init
  init();

})(); // IIFE end



// diary
/* Secret Diary JS — upgraded: glitter lock, pw strength, emoji picker
   Ensure this runs after the diary HTML. Uses Web Crypto API as before.
*/
(() => {
  /* ---------- same crypto helpers & functions as before ---------- */
  const STORAGE_KEY = 'diary_enc_v1';
  const SALT_BYTES = 16;
  const IV_BYTES = 12;
  const PBKDF2_ITER = 200000;
  const ALGO = { name: 'AES-GCM', length: 256 };
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function toBase64(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))); }
  function fromBase64(b64) { const str = atob(b64); const buf = new Uint8Array(str.length); for (let i=0;i<str.length;i++) buf[i] = str.charCodeAt(i); return buf.buffer; }
  function randBytes(n){ const a=new Uint8Array(n); crypto.getRandomValues(a); return a; }

  async function deriveKey(password, salt){
    const pwKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations: PBKDF2_ITER, hash:'SHA-256'}, pwKey, ALGO, false, ['encrypt','decrypt']);
  }
  async function encryptObject(obj, password){
    const salt = randBytes(SALT_BYTES); const iv = randBytes(IV_BYTES); const key = await deriveKey(password, salt);
    const data = enc.encode(JSON.stringify(obj));
    const ct = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, data);
    return {version:1, salt: toBase64(salt.buffer), iv: toBase64(iv.buffer), ciphertext: toBase64(ct)};
  }
  async function decryptObject(blob, password){
    const salt = fromBase64(blob.salt); const iv = fromBase64(blob.iv); const ct = fromBase64(blob.ciphertext);
    const key = await deriveKey(password, salt);
    try { const plain = await crypto.subtle.decrypt({name:'AES-GCM', iv}, key, ct); return JSON.parse(dec.decode(plain)); }
    catch(e){ throw new Error('Decryption failed'); }
  }
  function saveEncryptedToStorage(encBlob){ localStorage.setItem(STORAGE_KEY, JSON.stringify(encBlob)); }
  function readEncryptedFromStorage(){ const raw = localStorage.getItem(STORAGE_KEY); return raw ? JSON.parse(raw) : null; }
  function clearStorage(){ localStorage.removeItem(STORAGE_KEY); }

  /* ---------- DOM ---------- */
  const createBox = document.getElementById('diary-create');
  const createBtn = document.getElementById('diary-create-btn');
  const newPassInput = document.getElementById('diary-new-pass');
  const newPassConfirm = document.getElementById('diary-new-pass-confirm');
  const strengthBar = document.getElementById('diary-strength-fill');
  const strengthText = document.getElementById('diary-strength-text');

  const unlockBox = document.getElementById('diary-unlock');
  const unlockBtn = document.getElementById('diary-unlock-btn');
  const passInput = document.getElementById('diary-pass');
  const resetBtn = document.getElementById('diary-reset-btn');

  const mainBox = document.getElementById('diary-main');
  const lockBtn = document.getElementById('diary-lock-btn');
  const changePassBtn = document.getElementById('diary-change-pass');
  const exportBtn = document.getElementById('diary-export');
  const importInput = document.getElementById('diary-import');

  const moodSel = document.getElementById('diary-mood');
  const textArea = document.getElementById('diary-text');
  const saveBtn = document.getElementById('diary-save');
  const clearEntryBtn = document.getElementById('diary-clear-entry');
  const listEl = document.getElementById('diary-list');

  const changeArea = document.getElementById('diary-change-area');
  const oldPassInput = document.getElementById('diary-old-pass');
  const newPass2 = document.getElementById('diary-new-pass2');
  const newPass2Confirm = document.getElementById('diary-new-pass2-confirm');
  const strengthBar2 = document.getElementById('diary-strength-fill2');
  const strengthText2 = document.getElementById('diary-strength-text2');
  const changeSaveBtn = document.getElementById('diary-change-save');
  const changeCancelBtn = document.getElementById('diary-change-cancel');

  const msgEl = document.getElementById('diary-msg');
  const lockWrap = document.getElementById('diary-lock-wrap');

  const emojiToggle = document.getElementById('diary-emoji-toggle');
  const emojiPicker = document.getElementById('diary-emoji-picker');

  let unlockedData = null;
  let currentPassword = null;

  function makeEmptyData(){ return { createdAt: new Date().toISOString(), entries: [] }; }
  function show(el){ el.classList.remove('hidden'); }
  function hide(el){ el.classList.add('hidden'); }
  function setMsg(txt, err=false){ msgEl.textContent = txt; msgEl.style.color = err ? '#b02a5b' : '#2e7d32'; }

  function escapeHtml(s){ return String(s).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch])); }

  /* ---------- Password strength (simple heuristic) ---------- */
  function scorePassword(pw){
    let score = 0;
    if (pw.length >= 8) score += 1;
    if (pw.length >= 12) score += 1;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
    if (/[0-9]/.test(pw)) score += 1;
    if (/[^A-Za-z0-9]/.test(pw)) score += 1;
    return score; // 0..5
  }
  function updateStrengthUI(pw, fillEl, textEl){
    const s = scorePassword(pw);
    const pct = (s / 5) * 100;
    fillEl.style.width = pct + '%';
    let label = 'Weak';
    let color = '#ff9ec4';
    if (s >= 4) { label = 'Strong'; color = '#2e7d32'; }
    else if (s >= 3) { label = 'Good'; color = '#ff8a65'; }
    else if (s >=1) { label = 'Weak'; color = '#ffb74d'; }
    else { label = 'Very weak'; color = '#ffd6e5'; }
    fillEl.style.background = color;
    textEl.textContent = `Strength: ${label}`;
  }
  newPassInput.addEventListener('input', () => updateStrengthUI(newPassInput.value, strengthBar, strengthText));
  newPass2.addEventListener('input', () => updateStrengthUI(newPass2.value, strengthBar2, strengthText2));

  /* ---------- render entries ---------- */
  function renderEntries(){
    listEl.innerHTML = '';
    if (!unlockedData || !unlockedData.entries.length){
      listEl.innerHTML = '<div style="color:#666;padding:8px">No entries yet — your private fairy-tale book awaits ✨</div>';
      return;
    }
    const arr = unlockedData.entries.slice().reverse();
    arr.forEach((e, idx) => {
      const wrap = document.createElement('div'); wrap.className = 'diary-entry';
      const left = document.createElement('div'); left.className = 'left';
      left.innerHTML = `<div class="meta">${escapeHtml(e.date)} • ${escapeHtml(e.mood)}</div>
                        <div style="margin-top:6px">${escapeHtml(e.text)}</div>`;
      const right = document.createElement('div');
      const del = document.createElement('button'); del.textContent = 'Delete';
      del.onclick = () => {
        if (!confirm('Delete this entry? This is permanent.')) return;
        const originalIndex = unlockedData.entries.length - 1 - idx;
        unlockedData.entries.splice(originalIndex, 1);
        saveUnlockedData();
        renderEntries();
      };
      right.appendChild(del);
      wrap.appendChild(left); wrap.appendChild(right); listEl.appendChild(wrap);
    });
  }

  async function saveUnlockedData(){
    if (!currentPassword || !unlockedData) return;
    setMsg('Saving...', false);
    try{
      const encBlob = await encryptObject(unlockedData, currentPassword);
      saveEncryptedToStorage(encBlob);
      setMsg('Saved ✨', false);
      renderEntries();
    } catch(e){ console.error(e); setMsg('Failed to save (encryption).', true); }
  }

  /* ---------- create diary ---------- */
  createBtn.addEventListener('click', async () => {
    const p1 = newPassInput.value || '', p2 = newPassConfirm.value || '';
    if (!p1 || p1.length < 6) { setMsg('Choose password (min 6 chars).', true); return; }
    if (p1 !== p2) { setMsg('Passwords do not match.', true); return; }
    try{
      setMsg('Creating diary...', false);
      const data = makeEmptyData();
      const encBlob = await encryptObject(data, p1);
      saveEncryptedToStorage(encBlob);
      newPassInput.value = ''; newPassConfirm.value = '';
      setMsg('Diary created! Please unlock with your password.', false);
      hide(createBox); show(unlockBox);
    }catch(e){ console.error(e); setMsg('Failed to create diary.', true); }
  });

  /* ---------- UI init ---------- */
  function adjustInitialUI(){
    const enc = readEncryptedFromStorage();
    if (!enc){ show(createBox); hide(unlockBox); hide(mainBox); }
    else { hide(createBox); show(unlockBox); hide(mainBox); }
    setMsg('');
  }

  /* ---------- unlock ---------- */
  unlockBtn.addEventListener('click', async () => {
    const pass = passInput.value || '';
    if (!pass) { setMsg('Enter your password to unlock.', true); return; }
    const blob = readEncryptedFromStorage();
    if (!blob) { setMsg('No diary found, please create one.', true); return; }
    try{
      setMsg('Unlocking...', false);
      const data = await decryptObject(blob, pass);
      unlockedData = data; currentPassword = pass;
      passInput.value = '';
      hide(unlockBox); show(mainBox);
      renderEntries();
      setMsg('Unlocked. Your diary is private on this device.', false);
      // glitter unlocked
      lockWrap.classList.add('unlocked');
    }catch(e){ console.error(e); setMsg('Wrong password or corrupt data.', true); }
  });

  /* ---------- reset/delete ---------- */
  resetBtn.addEventListener('click', () => {
    if (!confirm('Delete the diary on this device? This will erase all encrypted entries permanently.')) return;
    clearStorage(); unlockedData = null; currentPassword = null;
    setMsg('Diary deleted. You can create a new one.', false);
    lockWrap.classList.remove('unlocked');
    adjustInitialUI();
  });

  /* ---------- save entry ---------- */
  saveBtn.addEventListener('click', async () => {
    const text = (textArea.value || '').trim(); const mood = moodSel.value || '';
    if (!text) { setMsg('Write something before saving.', true); return; }
    const entry = { date: new Date().toLocaleString(), mood, text };
    if (!unlockedData) unlockedData = makeEmptyData();
    unlockedData.entries.push(entry);
    textArea.value = '';
    await saveUnlockedData();
    setMsg('Entry saved privately ✨', false);
    // small sparkle animation by toggling class on lock wrap quickly
    lockWrap.classList.add('save-spark');
    setTimeout(()=>lockWrap.classList.remove('save-spark'), 700);
    renderEntries();
  });

  clearEntryBtn.addEventListener('click', ()=> textArea.value='');

  /* ---------- lock diary ---------- */
  lockBtn.addEventListener('click', ()=> {
    unlockedData = null; currentPassword = null;
    hide(mainBox); show(unlockBox);
    setMsg('Diary locked.', false);
    lockWrap.classList.remove('unlocked');
  });

  /* ---------- export / import ---------- */
  exportBtn.addEventListener('click', ()=> {
    const blob = readEncryptedFromStorage(); if (!blob){ setMsg('Nothing to export.', true); return; }
    const filename = `diary-backup-${new Date().toISOString().slice(0,10)}.json`;
    const a = document.createElement('a'); a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(blob));
    a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setMsg('Backup downloaded — keep it safe.', false);
  });

  importInput.addEventListener('change', (ev) => {
    const file = ev.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target.result);
        if (!json.ciphertext || !json.salt || !json.iv) throw new Error('Invalid backup file');
        if (!confirm('Import backup and replace current diary on this device?')) { importInput.value = ''; return; }
        saveEncryptedToStorage(json); setMsg('Backup imported. Unlock with original password.', false);
        adjustInitialUI();
      } catch (err) { console.error(err); setMsg('Invalid backup file.', true); } finally { importInput.value = ''; }
    };
    reader.readAsText(file);
  });

  /* ---------- change password ---------- */
  changePassBtn.addEventListener('click', () => { show(changeArea); });
  changeCancelBtn.addEventListener('click', () => { hide(changeArea); });

  changeSaveBtn.addEventListener('click', async () => {
    const oldP = oldPassInput.value||'', newP = newPass2.value||'', newPC = newPass2Confirm.value||'';
    if (!oldP || !newP || newP.length < 6){ setMsg('Enter valid passwords (min 6 chars).', true); return; }
    if (newP !== newPC){ setMsg('New passwords do not match.', true); return; }
    try {
      setMsg('Verifying current password...', false);
      const stored = readEncryptedFromStorage(); if (!stored){ setMsg('No diary data found.', true); return; }
      const data = await decryptObject(stored, oldP);
      const newBlob = await encryptObject(data, newP);
      saveEncryptedToStorage(newBlob);
      unlockedData = data; currentPassword = newP; oldPassInput.value=''; newPass2.value=''; newPass2Confirm.value='';
      hide(changeArea); setMsg('Password changed successfully.', false);
    } catch(e){ console.error(e); setMsg('Current password incorrect.', true); }
  });

  /* ---------- emoji picker ---------- */
  const EMOJI_SET = ['✨','💖','😌','😩','🌸','🔥','🌿','🩸','🍵','💅','🥰','😴','🤍','🍓','🪄','💧','🌞','🎀'];
  function renderEmojiPicker(){
    emojiPicker.innerHTML = '';
    EMOJI_SET.forEach(e => {
      const b = document.createElement('button'); b.type='button'; b.textContent = e;
      b.onclick = () => { insertAtCursor(textArea, e + ' '); textArea.focus(); };
      emojiPicker.appendChild(b);
    });
  }
  function insertAtCursor(myField, myValue) {
    // IE support not needed; modern browsers
    const start = myField.selectionStart || 0;
    const end = myField.selectionEnd || 0;
    const text = myField.value;
    myField.value = text.substring(0, start) + myValue + text.substring(end, text.length);
    const pos = start + myValue.length;
    myField.selectionStart = myField.selectionEnd = pos;
  }
  emojiToggle.addEventListener('click', ()=> {
    emojiPicker.classList.toggle('hidden');
    const show = !emojiPicker.classList.contains('hidden');
    emojiPicker.setAttribute('aria-hidden', !show);
  });
  renderEmojiPicker();

  /* ---------- init UI ---------- */
  function init(){
    if (!localStorage.getItem(STORAGE_KEY)) { show(createBox); hide(unlockBox); hide(mainBox); }
    else { hide(createBox); show(unlockBox); hide(mainBox); }
    setMsg('');
  }
  init();

})(); // end IIFE



// helpdesk
const chatWindow = document.getElementById('chat-window');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');

function addMessage(text, sender) {
  const div = document.createElement('div');
  div.classList.add('chat-message', sender);
  div.textContent = text;
  chatWindow.appendChild(div);
  chatWindow.scrollTop = chatWindow.scrollHeight;
}

// Main questions
const mainQuestions = [
  { q: "Feeling itchy or odor down there?", a: "Try our Infection Flusher Set 💖✨" },
  { q: "Strong urine?", a: "Try our Dried Cranberry Gummies ✨💌" },
  { q: "Uncomfortable period cramps?", a: "Soothing herbal products can help ease cramps 💖" },
  { q: "Razor bumps or ingrown hair?", a: "Try our Razor Bump Removal Cream 💕" },
  { q: "Other 💌", a: "", whatsapp: true },
  { q: "More 💕", a: "", more: true }
];

// Extra questions shown under "More"
const moreQuestions = [
  { q: "Dryness down there?", a: "Try our Smooth Coochie Serum 💖" },
  { q: "PMS bloating and mood swings?", a: "Herbal teas and wellness tips 💕" },
  { q: "Vaginal odor after sex?", a: "Our Infection Flusher and Cranberry Gummies help ✨" },
  { q: "Want to boost feminine hygiene naturally?", a: "Check our gentle cleansing products 🌸" },
  { q: "Curious about safe herbal remedies?", a: "We offer herbal wellness tips and safe products 💖" },
  { q: "Want to boost libido or sensitivity?", a: "Try our intimate care products 💕" },
  { q: "Hair thinning or slow growth?", a: "Use our Hair Growth Oil or Butter 🌸" },
  { q: "Want smooth, glowing skin?", a: "Try our body scrubs and serums ✨" }
];

function showQuestions(questions) {
  questions.forEach(item => {
    const btn = document.createElement('button');
    btn.textContent = item.q;
    btn.classList.add('question-btn');

    btn.addEventListener('click', () => {
      addMessage(item.q, 'user');

      if (item.whatsapp) {
        window.open('https://wa.me/08146375308?text=Hi%20Pinky!%20I%20need%20help%20with%20something.', '_blank');
        addMessage('Redirecting you to WhatsApp 💌', 'bot');
      } else if (item.more) {
        showQuestions(moreQuestions);
        btn.disabled = true; // prevent clicking More multiple times
      } else {
        setTimeout(() => addMessage(item.a, 'bot'), 500);
      }
    });

    chatWindow.appendChild(btn);
  });
  chatWindow.scrollTop = chatWindow.scrollHeight;
}

// Handle sending "Hi" to start chat
chatSend.addEventListener('click', () => {
  const text = chatInput.value.trim();
  if (!text) return;

  addMessage(text, 'user');
  chatInput.value = '';

  if (text.toLowerCase() === "hi") {
    setTimeout(() => addMessage("Hello Queen! 👑 Welcome to Pinky Chatbox 💖", 'bot'), 500);
    setTimeout(() => showQuestions(mainQuestions), 1000);
  } else {
    setTimeout(() => addMessage("Please type 'Hi' to start chatting 💌", 'bot'), 500);
  }
});

chatInput.addEventListener('keypress', e => {
  if (e.key === 'Enter') chatSend.click();
});





// ANONYMOUS
/* Community Wall JS
   - saves posts in localStorage
   - anonymous nickname generator
   - reactions, comments, delete own posts
   - simple search and "My posts" filter
   - report button opens WhatsApp prefilled message
*/

(() => {
  const STORAGE_KEY = 'bbw_community_posts_v1';
  const UID_KEY = 'bbw_anon_uid';
  const nickEl = document.getElementById('cw-nickname');
  const nickDisplay = document.getElementById('cw-nick-display');
  const nickRefreshBtn = document.getElementById('cw-nickname-refresh');
  const moodSel = document.getElementById('cw-mood');
  const textEl = document.getElementById('cw-text');
  const postBtn = document.getElementById('cw-post-btn');
  const clearBtn = document.getElementById('cw-clear-btn');
  const feedEl = document.getElementById('cw-feed');
  const countEl = document.getElementById('cw-count');
  const searchInput = document.getElementById('cw-search');
  const myPostsBtn = document.getElementById('cw-my-posts');
  const allPostsBtn = document.getElementById('cw-all-posts');

  // WhatsApp report/shop
  const WHATSAPP_NUMBER = '2348146375308';
  const SHOP_LINK = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('Hi Beauty&Bodywellness! I saw something on the Community Wall and I need help.')}`;
  document.getElementById('cw-shop-btn').href = SHOP_LINK;

  // local user id
  function getOrCreateUID(){
    let uid = localStorage.getItem(UID_KEY);
    if (!uid) {
      uid = 'u_' + Math.random().toString(36).slice(2,10);
      localStorage.setItem(UID_KEY, uid);
    }
    return uid;
  }
  const currentUID = getOrCreateUID();

  // nickname generation
  const NICKS = ['Softie','GlowBabe','PinkQueen','HoneyBee','CoochieSis','MoonBabe','FemiStar','BlushGal','Rosebud','Sweetie','SugarPop'];
  function randNick(){
    const base = NICKS[Math.floor(Math.random()*NICKS.length)];
    const num = String(Math.floor(Math.random()*900)+100);
    return `${base}#${num}`;
  }
  function showNick(){
    const n = localStorage.getItem('bbw_nick') || randNick();
    localStorage.setItem('bbw_nick', n);
    nickEl.textContent = n;
    nickDisplay.textContent = n;
  }
  nickRefreshBtn.addEventListener('click', () => {
    const n = randNick();
    localStorage.setItem('bbw_nick', n);
    showNick();
  });

  // storage helpers
  function readPosts(){
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }
  function savePosts(arr){ localStorage.setItem(STORAGE_KEY, JSON.stringify(arr)); }

  // create new post
  postBtn.addEventListener('click', () => {
    const text = (textEl.value || '').trim();
    if (!text) { alert('Write a message to post.'); return; }
    const posts = readPosts();
    const nick = localStorage.getItem('bbw_nick') || randNick();
    const id = 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2,6);
    const post = {
      id,
      nick,
      ownerId: currentUID,
      mood: moodSel.value,
      text,
      createdAt: new Date().toISOString(),
      reactions: { heart:0, sad:0, wow:0, fire:0 },
      reactionBy: {}, // {uid: 'heart'}
      comments: [] // { id, uid, nick, text, createdAt }
    };
    posts.push(post);
    savePosts(posts);
    textEl.value = '';
    renderFeed();
    scrollToPost(id);
  });

  clearBtn.addEventListener('click', () => { textEl.value = ''; });

  // render feed
  function timeAgo(iso){
    const d = new Date(iso);
    const diff = Math.floor((Date.now() - d.getTime())/1000);
    if (diff < 60) return `${diff}s`;
    if (diff < 3600) return `${Math.floor(diff/60)}m`;
    if (diff < 86400) return `${Math.floor(diff/3600)}h`;
    return d.toLocaleDateString();
  }

  function renderFeed(filterMy=false, search=''){
    const posts = readPosts().slice().reverse();
    feedEl.innerHTML = '';
    let count = 0;
    posts.forEach(post => {
      if (filterMy && post.ownerId !== currentUID) return;
      if (search && !((post.text + post.nick + post.mood).toLowerCase().includes(search.toLowerCase()))) return;
      count++;
      const card = document.createElement('div');
      card.className = 'post-card';
      card.dataset.id = post.id;

      const left = document.createElement('div'); left.className = 'post-left';
      const avatar = document.createElement('div'); avatar.className = 'post-avatar';
      avatar.textContent = post.nick.split('#')[0].slice(0,2).toUpperCase();
      left.appendChild(avatar);

      const body = document.createElement('div'); body.className = 'post-body';
      const meta = document.createElement('div'); meta.className = 'post-meta';
      const name = document.createElement('div'); name.className = 'post-name'; name.textContent = post.nick;
      const when = document.createElement('div'); when.className = 'post-time'; when.textContent = timeAgo(post.createdAt);
      meta.appendChild(name); meta.appendChild(when);

      const text = document.createElement('div'); text.className = 'post-text'; text.textContent = (post.mood ? post.mood + ' ' : '') + post.text;

      // actions: reactions and comment form
      const actions = document.createElement('div'); actions.className = 'post-actions';

      // reaction helper
      function makeReaction(name, emoji, count){
        const btn = document.createElement('button'); btn.className = 'reaction'; btn.type='button';
        btn.innerHTML = `${emoji} <span class="count">${count}</span>`;
        btn.addEventListener('click', () => {
          toggleReaction(post.id, name);
        });
        return btn;
      }

      actions.appendChild(makeReaction('heart','💖', post.reactions.heart));
      actions.appendChild(makeReaction('sad','😭', post.reactions.sad));
      actions.appendChild(makeReaction('wow','😮', post.reactions.wow));
      actions.appendChild(makeReaction('fire','🔥', post.reactions.fire));

      // comment area
      const commentList = document.createElement('div'); commentList.className = 'comment-list';
      post.comments.forEach(c => {
        const cm = document.createElement('div'); cm.className = 'comment';
        cm.innerHTML = `<div class="c-left"><strong>${c.nick}</strong> • <span class="small-time">${timeAgo(c.createdAt)}</span><div style="margin-top:6px">${c.text}</div></div>`;
        const right = document.createElement('div'); right.className = 'c-right';
        // delete if owner
        if (c.uid === currentUID) {
          const del = document.createElement('button'); del.textContent = 'Delete'; del.addEventListener('click', () => {
            if (!confirm('Delete your comment?')) return;
            removeComment(post.id, c.id);
          });
          right.appendChild(del);
        }
        cm.appendChild(right);
        commentList.appendChild(cm);
      });

      // quick comment form
      const cmWrap = document.createElement('div'); cmWrap.style.marginTop = '8px';
      const input = document.createElement('input'); input.type='text'; input.placeholder = 'Write a supportive reply...'; input.style.padding = '8px 10px'; input.style.borderRadius='10px'; input.style.border='1px solid #f1d7e3'; input.style.width='70%';
      const cbtn = document.createElement('button'); cbtn.className='tiny'; cbtn.textContent='Reply';
      cbtn.addEventListener('click', () => {
        const val = (input.value||'').trim(); if (!val) { alert('Write something'); return; }
        addComment(post.id, val);
        input.value = '';
      });
      cmWrap.appendChild(input); cmWrap.appendChild(cbtn);

      // report button (sends to WhatsApp with prefilled message)
      const report = document.createElement('button'); report.className='tiny ghost'; report.textContent='Report';
      report.addEventListener('click', () => {
        const msg = `Hi Beauty&Bodywellness team, I want to report a community post (id: ${post.id}).`;
        window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`, '_blank');
      });

      // delete post button (only for owner)
      if (post.ownerId === currentUID) {
        const delPost = document.createElement('button'); delPost.className='tiny'; delPost.textContent='Delete Post';
        delPost.addEventListener('click', () => {
          if (!confirm('Delete this post?')) return;
          deletePost(post.id);
        });
        actions.appendChild(delPost);
      } else {
        actions.appendChild(report);
      }

      body.appendChild(meta);
      body.appendChild(text);
      body.appendChild(actions);
      body.appendChild(commentList);
      body.appendChild(cmWrap);

      card.appendChild(left); card.appendChild(body);
      feedEl.appendChild(card);
    });

    countEl.textContent = `${count} post${count === 1 ? '' : 's'}`;
  }

  // reactions and toggling
  function toggleReaction(postId, reactionName){
    const posts = readPosts();
    const post = posts.find(p => p.id === postId);
    if (!post) return;
    const prev = post.reactionBy[currentUID];
    if (prev === reactionName) {
      // unreact
      post.reactions[reactionName] = Math.max(0, post.reactions[reactionName]-1);
      delete post.reactionBy[currentUID];
    } else {
      // remove previous
      if (prev) post.reactions[prev] = Math.max(0, post.reactions[prev]-1);
      // add new
      post.reactions[reactionName] = (post.reactions[reactionName]||0)+1;
      post.reactionBy[currentUID] = reactionName;
    }
    savePosts(posts);
    renderFeed(currentFilterMy, currentSearch);
  }

  // comments
  function addComment(postId, text){
    const posts = readPosts();
    const post = posts.find(p => p.id === postId); if (!post) return;
    const c = { id: 'c_'+Date.now()+'_'+Math.random().toString(36).slice(2,6), uid: currentUID, nick: (localStorage.getItem('bbw_nick')||randNick()), text, createdAt: new Date().toISOString() };
    post.comments.push(c);
    savePosts(posts);
    renderFeed(currentFilterMy, currentSearch);
  }
  function removeComment(postId, commentId){
    const posts = readPosts();
    const post = posts.find(p => p.id === postId); if (!post) return;
    post.comments = post.comments.filter(c => c.id !== commentId);
    savePosts(posts);
    renderFeed(currentFilterMy, currentSearch);
  }

  // delete post
  function deletePost(postId){
    let posts = readPosts();
    posts = posts.filter(p => p.id !== postId);
    savePosts(posts);
    renderFeed(currentFilterMy, currentSearch);
  }

  // utilities
  function randNick(){ const list = ['Softie','GlowBabe','PinkQueen','HoneyBee','CoochieSis','MoonBabe','FemiStar','BlushGal','Rosebud','Sweetie','SugarPop']; return `${list[Math.floor(Math.random()*list.length)]}#${String(Math.floor(Math.random()*900)+100)}`; }

  // search + filters
  let currentFilterMy = false;
  let currentSearch = '';
  searchInput.addEventListener('input', (e) => {
    currentSearch = e.target.value.trim();
    renderFeed(currentFilterMy, currentSearch);
  });
  myPostsBtn.addEventListener('click', () => {
    currentFilterMy = true; myPostsBtn.classList.add('hidden'); allPostsBtn.classList.remove('hidden');
    renderFeed(currentFilterMy, currentSearch);
  });
  allPostsBtn.addEventListener('click', () => {
    currentFilterMy = false; myPostsBtn.classList.remove('hidden'); allPostsBtn.classList.add('hidden');
    renderFeed(currentFilterMy, currentSearch);
  });

  // scroll to a post after posting
  function scrollToPost(id){
    setTimeout(()=> {
      const el = document.querySelector(`[data-id="${id}"]`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 200);
  }

  // init
  function init(){
    showNickOnLoad();
    renderFeed();
  }
  function showNickOnLoad(){
    if (!localStorage.getItem('bbw_nick')) localStorage.setItem('bbw_nick', randNick());
    showNick();
  }
  function showNick(){
    const n = localStorage.getItem('bbw_nick') || randNick();
    document.getElementById('cw-nickname').textContent = n;
    document.getElementById('cw-nick-display').textContent = n;
  }

  init();

})();


// Generate random sparkles ✨
const section = document.querySelector('.hormonal-section');

for (let i = 0; i < 25; i++) {
  const sparkle = document.createElement('div');
  sparkle.classList.add('sparkle');
  sparkle.style.top = `${Math.random() * 100}%`;
  sparkle.style.left = `${Math.random() * 100}%`;
  sparkle.style.animationDelay = `${Math.random() * 3}s`;
  section.appendChild(sparkle);
}

// about
// small script: generate a few soft floating sparkles inside the .bbw-sparkles container
(function(){
  const container = document.querySelector('.bbw-sparkles');
  if (!container) return;
  const count = 18;
  for (let i=0;i<count;i++){
    const el = document.createElement('div');
    el.className = 'bbw-dot';
    const size = 6 + Math.floor(Math.random()*12);
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.position = 'absolute';
    el.style.left = `${Math.random()*100}%`;
    el.style.top = `${Math.random()*100}%`;
    el.style.borderRadius = '50%';
    el.style.background = 'rgba(255,255,255,0.65)';
    el.style.filter = 'blur(2px)';
    el.style.opacity = (0.4 + Math.random()*0.6).toString();
    el.style.transform = `translate(-50%,-50%)`;
    el.style.transition = `transform ${8+Math.random()*12}s linear`;
    container.appendChild(el);

    // gentle float
    (function animateDot(node){
      const dx = (Math.random()*40 - 20);
      const dy = (Math.random()*40 - 20);
      node.animate([
        { transform: `translate(-50%,-50%) translate(0px,0px)` },
        { transform: `translate(-50%,-50%) translate(${dx}px, ${dy}px)` },
        { transform: `translate(-50%,-50%) translate(0px,0px)` }
      ], { duration: 8000 + Math.random()*8000, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    })(el);
  }
})();

// manifestion
/* Manifestation Jar JS — 3D glass jar with sparkles around jar
   - saves notes to localStorage
   - adds floating bubble inside jar (no visible text outside)
   - modal shows full text list (short bubble view only inside jar)
   - chime + shake + glow animation
*/

(function(){
  const STORAGE_KEY = 'bbw_manifestations_v2';
  const input = document.getElementById('mj-input');
  const addBtn = document.getElementById('mj-add');
  const viewBtn = document.getElementById('mj-view');
  const clearBtn = document.getElementById('mj-clear');
  const jarEl = document.getElementById('jar');
  const bubblesLayer = document.getElementById('bubbles');
  const modal = document.getElementById('mj-modal');
  const modalList = document.getElementById('mj-modal-list');
  const closeBtn = document.getElementById('mj-close');
  const chime = document.getElementById('mj-chime');
  const sparklesLayer = document.getElementById('sparkles');

  // load saved notes
  let notes = loadNotes();

  // generate sparkles around jar (kept in sparklesLayer)
  function makeSparkles(count=18){
    sparklesLayer.innerHTML = '';
    for(let i=0;i<count;i++){
      const s = document.createElement('div');
      s.className = 'sparkle-dot';
      const size = 6 + Math.random()*8;
      s.style.width = size + 'px';
      s.style.height = size + 'px';
      s.style.position = 'absolute';
      // keep them around jar area
      s.style.left = (30 + Math.random()*60) + '%'; // % within sparklesLayer
      s.style.top = (10 + Math.random()*70) + '%';
      s.style.borderRadius = '50%';
      s.style.background = 'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.95), rgba(255,200,230,0.9))';
      s.style.opacity = 0.85 * (0.5 + Math.random()*0.6);
      s.style.filter = 'blur(' + (Math.random()*2.2) + 'px)';
      // gentle float animation
      s.animate([
        { transform: 'translateY(0px)'},
        { transform: `translateY(${(Math.random()*18 - 9).toFixed(1)}px)`},
        { transform: 'translateY(0px)'}
      ], { duration: 4000 + Math.random()*6000, iterations: Infinity, direction:'alternate', easing:'ease-in-out' });
      sparklesLayer.appendChild(s);
    }
  }

  // create a bubble visually inside jar (no text)
  function createBubbleVisual(id){
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    // random x within jar width
    const left = 12 + Math.random()*72; // percent
    const bottom = 6 + Math.random()*46; // percent from bottom
    bubble.style.left = left + '%';
    bubble.style.bottom = bottom + '%';
    bubblesLayer.appendChild(bubble);

    // entrance animation
    requestAnimationFrame(()=> {
      bubble.style.opacity = '1';
      bubble.style.transform = `translateY(${ -10 - Math.random()*18 }px) scale(1)`;
    });

    // slow float
    const floatDur = 6000 + Math.random()*6000;
    bubble.animate([
      { transform: bubble.style.transform },
      { transform: `translateY(${ -20 - Math.random()*30 }px) translateX(${(Math.random()*10-5).toFixed(1)}px)` },
      { transform: bubble.style.transform }
    ], { duration: floatDur, iterations: Infinity, direction:'alternate', easing:'ease-in-out' });

    // keep data attribute for linking deletions if needed
    bubble.dataset.id = id;
  }

  // animate a falling "note" from input area into jar then add bubble
  function animateDropAndAdd(noteObj){
    // create transient floating element near top center
    const float = document.createElement('div');
    float.className = 'float-note';
    float.style.position = 'fixed';
    float.style.zIndex = 120;
    float.style.left = (window.innerWidth/2 - 90 + (Math.random()*160 - 80)) + 'px';
    float.style.top = (window.innerHeight*0.12) + 'px';
    float.style.width = '180px';
    float.style.padding = '8px 10px';
    float.style.borderRadius = '8px';
    float.style.background = 'linear-gradient(180deg,#fff7fb,#fff0f6)';
    float.style.boxShadow = '0 12px 30px rgba(0,0,0,0.08)';
    float.style.color = '#52293a';
    float.style.fontSize = '0.9rem';
    float.style.textAlign = 'left';
    float.style.opacity = '1';
    float.textContent = noteObj.text.length > 80 ? noteObj.text.slice(0,77)+'...' : noteObj.text;
    document.body.appendChild(float);

    // calculate jar center dest
    const jarRect = jarEl.getBoundingClientRect();
    const destX = jarRect.left + jarRect.width*0.5 - 90 + (Math.random()*40-20);
    const destY = jarRect.top + jarRect.height*0.55;

    const dur = 700 + Math.random()*300;
    float.animate([
      { transform: 'translateY(0) scale(1)', opacity:1 },
      { transform: `translate(${destX - (window.innerWidth/2) }px, ${destY - (window.innerHeight*0.12)}px) scale(.92)`, opacity:1 },
      { transform: `translate(${destX - (window.innerWidth/2) }px, ${destY - (window.innerHeight*0.12)}px) scale(.6)`, opacity:0.0 }
    ], { duration: dur, easing: 'cubic-bezier(.2,.9,.3,1)' });

    // after animation, remove float and create circle inside jar
    setTimeout(()=> {
      float.remove();
      createBubbleVisual(noteObj.id);
    }, dur + 40);
  }

  // save notes list
  function saveNotes(){
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(notes)); } catch(e) { console.warn('Storage failed'); }
  }

  function loadNotes(){
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch(e){ return []; }
  }

  // add function triggered by button
  function addNoteFromInput(){
    const text = (input.value || '').trim();
    if (!text) { alert('Write something short to add to your jar 💕'); input.focus(); return; }
    const newNote = { id: 'm' + Date.now(), text: text, date: (new Date()).toISOString(), done:false };
    notes.push(newNote);
    saveNotes();

    // play chime and animate jar
    safePlaySound(chime);
    jarEl.classList.add('shake','glow');
    setTimeout(()=> jarEl.classList.remove('shake'), 900);
    setTimeout(()=> jarEl.classList.remove('glow'), 1400);

    // create drop
    animateDropAndAdd(newNote);

    // clear input
    input.value = '';
  }

  // render existing notes as bubbles (on load)
  function renderExistingBubbles(){
    bubblesLayer.innerHTML = '';
    // show up to last 14 bubbles to avoid overcrowding
    const visible = notes.slice(-14);
    visible.forEach(n => createBubbleVisual(n.id));
  }

  // modal rendering for full text
  function openModal(){
    modal.classList.remove('hidden');
    renderModalList();
  }
  function closeModal(){
    modal.classList.add('hidden');
  }

  function renderModalList(){
    modalList.innerHTML = '';
    if (!notes.length) {
      modalList.innerHTML = '<div class="modal-item">No manifestations yet — your jar is waiting 💖</div>';
      return;
    }
    // show reverse chronological
    notes.slice().reverse().forEach(n => {
      const item = document.createElement('div');
      item.className = 'modal-item';
      const left = document.createElement('div'); left.className='item-left';
      left.innerHTML = `<div class="item-text">${escapeHtml(n.text)}</div><div class="item-date">${new Date(n.date).toLocaleString()}</div>`;
      const right = document.createElement('div'); right.className='item-actions';
      const del = document.createElement('button'); del.textContent='Delete'; del.className='btn ghost';
      del.addEventListener('click', ()=> { if(confirm('Delete this manifestation?')) deleteNote(n.id); });
      right.appendChild(del);
      item.appendChild(left); item.appendChild(right);
      modalList.appendChild(item);
    });
  }

  function deleteNote(id){
    notes = notes.filter(n => n.id !== id);
    saveNotes();
    renderModalList();
    // remove bubble visuals
    const el = bubblesLayer.querySelector(`[data-id="${id}"]`);
    if (el) el.remove();
  }

  function clearAll(){
    if (!confirm('Clear your jar? This will delete all saved manifestations.')) return;
    notes = [];
    saveNotes();
    bubblesLayer.innerHTML = '';
    renderModalList();
  }

  function escapeHtml(str){
    return String(str).replace(/[&<>"'`=\/]/g, function(s){ return ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','/':'&#x2F;','`':'&#x60;','=':'&#61;'}[s]); });
  }

  // safe play for sound (user gesture requirement)
  function safePlaySound(aud){
    try { aud.currentTime = 0; aud.volume = 0.6; aud.play().catch(()=>{}); } catch(e) {}
  }

  // event wiring
  addBtn.addEventListener('click', addNoteFromInput);
  viewBtn.addEventListener('click', openModal);
  clearBtn.addEventListener('click', clearAll);
  closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e)=> { if (e.target === modal) closeModal(); });

  // allow Ctrl+Enter to add
  input.addEventListener('keydown', (e)=> { if ((e.ctrlKey||e.metaKey) && e.key === 'Enter') addNoteFromInput(); });

  // initial
  makeSparkles(20);
  renderExistingBubbles();

})();


// intercourse
/* Sexual Activity Tracker JS
   - stores logs in localStorage key 'bbw_sex_logs'
   - tracker settings stored in localStorage key 'bbw_tracker_settings' when user uses mini-tracker
   - computes next expected period and if today > expectedPeriod and there was unprotected sex in the cycle window => gentle pregnancy message
*/

(function(){
  const STORAGE_LOGS = 'bbw_sex_logs';
  const STORAGE_TRACKER = 'bbw_tracker_settings';

  // DOM
  const dateInput = document.getElementById('sex-date');
  const hadSelect = document.getElementById('sex-had');
  const protectSelect = document.getElementById('sex-protect');
  const orgDec = document.getElementById('org-dec');
  const orgInc = document.getElementById('org-inc');
  const orgCountEl = document.getElementById('org-count');
  const saveBtn = document.getElementById('sex-save');
  const viewBtn = document.getElementById('sex-view');
  const resultBox = document.getElementById('sex-result');
  const modal = document.getElementById('sex-modal');
  const modalList = document.getElementById('sex-modal-list');
  const closeModalBtn = document.getElementById('sex-close');
  const clearBtn = document.getElementById('sex-clear');
  const saveSettingsBtn = document.getElementById('sex-save-settings');

  // mini-tracker elements (optional)
  const miniLast = document.getElementById('sex-lastPeriod');
  const miniCycle = document.getElementById('sex-cycleLength');

  // init defaults
  dateInput.value = (new Date()).toISOString().slice(0,10);
  let orgasmCount = 1;
  orgCountEl.textContent = orgasmCount;

  // load notes/logs
  function loadLogs(){
    try { return JSON.parse(localStorage.getItem(STORAGE_LOGS)) || []; }
    catch(e){ return []; }
  }
  function saveLogs(logs){ localStorage.setItem(STORAGE_LOGS, JSON.stringify(logs)); }

  // tracker settings (try to read from page's tracker if exists)
  function getTrackerSettings(){
    // priority: inputs with ids from main tracker (if exist) -> saved mini tracker -> null
    const globalLast = document.querySelector('#lastPeriod') ? document.querySelector('#lastPeriod').value : null;
    const globalCycle = document.querySelector('#cycleLength') ? document.querySelector('#cycleLength').value : null;
    if (globalLast && globalCycle){
      return { lastPeriod: globalLast, cycleLength: Number(globalCycle) };
    }
    // check mini-tracker input saved in localStorage
    try {
      const raw = localStorage.getItem(STORAGE_TRACKER);
      if (raw) return JSON.parse(raw);
    } catch(e){}
    // otherwise null
    return null;
  }

  // save mini-tracker settings
  saveSettingsBtn && saveSettingsBtn.addEventListener('click', () => {
    const lp = miniLast.value;
    const cycle = parseInt(miniCycle.value, 10);
    if (!lp || !cycle || cycle < 18) {
      alert('Please enter a valid last period date and cycle length (≥18).');
      return;
    }
    localStorage.setItem(STORAGE_TRACKER, JSON.stringify({ lastPeriod: lp, cycleLength: cycle }));
    alert('Settings saved for pregnancy-checking.');
  });

  // orgasm counter
  orgInc.addEventListener('click', ()=> {
    if (orgasmCount < 9) orgasmCount++;
    orgCountEl.textContent = orgasmCount;
  });
  orgDec.addEventListener('click', ()=> {
    if (orgasmCount > 0) orgasmCount--;
    orgCountEl.textContent = orgasmCount;
  });

  // helper: parse Y-M-D into date-only
  function parseDateYMD(v){
    if (!v) return null;
    const [y,m,d] = v.split('-').map(Number);
    return new Date(y, m-1, d);
  }
  function dateOnly(d){
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function addDays(d, n){ const r = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return r; }

  // compute next expected period start after lastPeriod
  function nextExpectedPeriod(lastPeriodStr, cycleLength){
    const lp = parseDateYMD(lastPeriodStr);
    if (!lp || !cycleLength) return null;
    const today = dateOnly(new Date());
    // advance cycles until after or equal today
    let k = 0;
    let candidate = dateOnly(addDays(lp, cycleLength * k));
    while (candidate.getTime() <= today.getTime() && k < 100){
      k++;
      candidate = dateOnly(addDays(lp, cycleLength * k));
    }
    return candidate;
  }

  // check pregnancy risk logic
  function checkPregnancyRisk(settings, logs){
    // settings: { lastPeriod: 'YYYY-MM-DD', cycleLength: number }
    if (!settings) return { status: 'no-settings', message: 'Link your period tracker (top) to enable automatic pregnancy risk checks.' };

    const nextPeriod = nextExpectedPeriod(settings.lastPeriod, settings.cycleLength);
    if (!nextPeriod) return { status: 'no-settings', message: 'Insufficient tracker data.' };

    const today = dateOnly(new Date());
    // if today <= expected, not late
    if (today.getTime() <= nextPeriod.getTime()) {
      return { status: 'not-late', message: `Next period expected: ${nextPeriod.toDateString()}. No late-period alert.` };
    }

    // period is late (today > expected)
    // find if any unprotected sex logged between lastPeriod and nextPeriod (i.e., the cycle window)
    const lp = parseDateYMD(settings.lastPeriod);
    const windowStart = lp;
    const windowEnd = nextPeriod; // exclusive or inclusive
    // filter logs that had unprotected sex and date within window
    const unprotected = logs.filter(l => {
      if (!l.had || l.protect === 'yes') return false;
      const ld = parseDateYMD(l.date);
      return ld && ld.getTime() >= windowStart.getTime() && ld.getTime() <= windowEnd.getTime();
    });

    if (unprotected.length > 0){
      return { status: 'possible-pregnancy', message: 'Your period is late and there was unprotected sex in this cycle. You may be pregnant — consider taking a pregnancy test.' };
    } else {
      // no unprotected sex in cycle
      return { status: 'late-no-unprotected', message: 'Your period is late but we did not find unprotected sex logged in this cycle. If you are worried, consider a test or tracking symptoms.' };
    }
  }

  // save log
  function saveLog(){
    const logs = loadLogs();
    const entry = {
      id: 's'+Date.now(),
      date: dateInput.value,
      had: hadSelect.value === 'yes',
      protect: protectSelect.value === 'yes' ? 'yes' : 'no',
      orgasms: orgasmCount,
      created: new Date().toISOString()
    };
    logs.push(entry);
    saveLogs(logs);

    // update result box with risk analysis
    const settings = getTrackerSettings();
    const analysis = checkPregnancyRisk(settings, logs);
    showResult(analysis);

    // show a small sparkle animation (use CSS class toggle)
    flashResultBox();

    return entry;
  }

  // show result message in the UI
  function showResult(analysis){
    resultBox.style.display = 'block';
    if (!analysis) {
      resultBox.textContent = 'Saved.';
      return;
    }

    resultBox.textContent = analysis.message;

    // style by status
    resultBox.style.background = analysis.status === 'possible-pregnancy' ? 'linear-gradient(180deg,#ffeef0,#ffdbe5)' : 'linear-gradient(180deg,#fff7fb,#fff0f6)';
    resultBox.style.border = analysis.status === 'possible-pregnancy' ? '1px solid rgba(255,80,120,0.18)' : '1px solid rgba(255,200,220,0.18)';

    // if possible pregnancy, add friendly guidance and CTA
    if (analysis.status === 'possible-pregnancy'){
      const extra = document.createElement('div');
      extra.style.marginTop = '10px';
      extra.style.fontWeight = '700';
      extra.innerHTML = `If you think you may be pregnant, consider taking a test. Need help? <a href="https://wa.me/2348146375308?text=Hi%20Beauty!%20I%20need%20help%20about%20possible%20pregnancy." target="_blank">Chat with us</a>`;
      // clear previous extra if exists
      const existingExtra = resultBox.querySelector('.extra');
      if (existingExtra) existingExtra.remove();
      extra.className = 'extra';
      resultBox.appendChild(extra);
    }
  }

  function flashResultBox(){
    resultBox.classList.add('flash');
    setTimeout(()=> resultBox.classList.remove('flash'), 1200);
  }

  // view modal
  function openModal(){
    const logs = loadLogs();
    modalList.innerHTML = '';
    if (!logs.length){
      modalList.innerHTML = '<div class="sex-log-item">No logs yet. Add a log to start.</div>';
    } else {
      // show recent first
      logs.slice().reverse().forEach(l => {
        const row = document.createElement('div');
        row.className = 'sex-log-item';
        const left = document.createElement('div');
        left.className = 'log-left';
        left.innerHTML = `${l.date} — ${l.had ? 'Sex' : 'No sex'}`;
        const meta = document.createElement('div');
        meta.className = 'log-meta';
        meta.innerHTML = `Protection: ${l.protect === 'yes' ? 'Yes' : 'No'} • Orgasms: ${l.orgasms}`;
        left.appendChild(meta);

        const right = document.createElement('div');
        right.className = 'log-actions';
        const del = document.createElement('button'); del.className='btn ghost'; del.textContent='Delete';
        del.addEventListener('click', ()=> {
          if (!confirm('Delete this log?')) return;
          deleteLog(l.id);
        });

        right.appendChild(del);
        row.appendChild(left);
        row.appendChild(right);
        modalList.appendChild(row);
      });
    }

    modal.classList.remove('hidden');
  }

  function deleteLog(id){
    let logs = loadLogs();
    logs = logs.filter(l => l.id !== id);
    saveLogs(logs);
    openModal(); // re-render
  }

  function clearAll(){
    if (!confirm('Clear all intimacy logs from this browser?')) return;
    localStorage.removeItem(STORAGE_LOGS);
    modalList.innerHTML = '';
    modal.classList.add('hidden');
    resultBox.style.display = 'none';
  }

  // wire events
  saveBtn.addEventListener('click', ()=> {
    const saved = saveLog();
    // small animation: show hearts briefly
    showHearts();
  });
  viewBtn.addEventListener('click', openModal);
  document.getElementById('sex-close').addEventListener('click', ()=> { modal.classList.add('hidden'); });
  clearBtn.addEventListener('click', clearAll);

  // small hearts animation when saved
  function showHearts(){
    const hearts = document.createElement('div');
    hearts.style.position = 'absolute';
    hearts.style.left = '50%';
    hearts.style.top = '18%';
    hearts.style.transform = 'translateX(-50%)';
    hearts.style.pointerEvents = 'none';
    // create some hearts
    for (let i=0;i<6;i++){
      const h = document.createElement('div');
      h.textContent = '💖';
      h.style.position='absolute';
      h.style.left = (Math.random()*120 - 60) + 'px';
      h.style.top = (Math.random()*30) + 'px';
      h.style.opacity = '0.9';
      h.style.fontSize = (12 + Math.random()*18) + 'px';
      hearts.appendChild(h);
      h.animate([
        { transform: 'translateY(0) scale(1)', opacity:1 },
        { transform: `translateY(${ -80 - Math.random()*40 }px) scale(0.8)`, opacity:0 }
      ], { duration: 900 + Math.random()*600, easing:'ease-out' });
    }
    document.querySelector('.sex-inner').appendChild(hearts);
    setTimeout(()=> hearts.remove(), 1600);
  }

  // initial load: if saved settings exist, populate mini-tracker
  (function init(){
    const savedTracker = (function(){ try { return JSON.parse(localStorage.getItem(STORAGE_TRACKER)); } catch(e){ return null; } })();
    if (savedTracker){
      if (miniLast) miniLast.value = savedTracker.lastPeriod || '';
      if (miniCycle) miniCycle.value = savedTracker.cycleLength || 28;
    } else {
      // attempt to copy from page-level tracker if present
      const pageLast = document.querySelector('#lastPeriod') ? document.querySelector('#lastPeriod').value : null;
      const pageCycle = document.querySelector('#cycleLength') ? document.querySelector('#cycleLength').value : null;
      if (pageLast && pageCycle){
        if (miniLast) miniLast.value = pageLast;
        if (miniCycle) miniCycle.value = pageCycle;
      }
    }

    // keep result box hidden until first save or check
    resultBox.style.display = 'none';
  })();

})();




const cookie = document.getElementById('cookie');
const cookieImg = document.getElementById('cookieImg');
const rewardMsg = document.getElementById('rewardMsg');

const rewards = [
  'Try Again Later',
  'Try Again Later',
  'Try Again Later',
  'Try Again Later',
  '5% Off Discount',
  'Free Delivery',
  '10% Off Discount',
  'Free Product'
];

// Check if user already broke a cookie this week
const lastBreak = localStorage.getItem('lastCookieBreak');
const now = new Date();
const oneWeek = 7 * 24 * 60 * 60 * 1000;

if (lastBreak && now - new Date(lastBreak) < oneWeek) {
  rewardMsg.textContent = "You've already broken your weekly cookie 🍪 Come back later!";
  cookie.style.pointerEvents = 'none';
}

cookie.addEventListener('click', () => {
  if (lastBreak && now - new Date(lastBreak) < oneWeek) return;

  cookieImg.classList.add('broken');
  setTimeout(() => {
    const reward = rewards[Math.floor(Math.random() * rewards.length)];
    rewardMsg.textContent = `🎉 ${reward}!`;
    cookieImg.classList.remove('broken');
    localStorage.setItem('lastCookieBreak', new Date().toISOString());
  }, 600);
});
