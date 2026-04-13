const metrics = [
  { key: "pillsPerDay",        label: "Pills/Doses per day",        max: 6 },
  { key: "timingComplexity",   label: "Timing Complexity (1–5)",    max: 5 },
  { key: "foodRestrictions",   label: "Food Restrictions (1–3)",    max: 3 },
  { key: "sideEffectSeverity", label: "Side-effect Severity (1–5)", max: 5 },
  { key: "monitoringNeeds",    label: "Monitoring Needs",           max: 5 }
];

const size = {
  width: 480,
  height: 520,
  margin: 60,
  labelOffset: 60
};

const burdenStyles = {
  pillsPerDay:        { label: "Frequency",     color: "#fd983fff", dash: null },
  timingComplexity:   { label: "Timing",        color: "#7d65ddff", dash: "3,2" },
  foodRestrictions:   { label: "Food",          color: "#46c44eff", dash: "1,2" },
  sideEffectSeverity: { label: "Side effects",  color: "#ff5959ff", dash: "6,3" },
  monitoringNeeds:    { label: "Monitoring",    color: "#5a9ac2ff", dash: "2,3" }
};

function dominantBurdenKey(med) {
  let bestKey = metrics[0].key;
  let bestScore = -Infinity;

  for (const m of metrics) {
    const v = +med[m.key] || 0;
    const score = v / (m.max || 1);
    if (score > bestScore) {
      bestScore = score;
      bestKey = m.key;
    }
  }
  return bestKey;
}

function colorForMedication(med) {
  const key = dominantBurdenKey(med);
  return burdenStyles[key]?.color || "#6B7280";
}

function dashForMedication(med) {
  const key = dominantBurdenKey(med);
  return burdenStyles[key]?.dash || null;
}

function dominantTagClassFromKey(domKey) {
  switch (domKey) {
    case "pillsPerDay": return "dom-pills";
    case "timingComplexity": return "dom-timing";
    case "foodRestrictions": return "dom-food";
    case "sideEffectSeverity": return "dom-effects";
    case "monitoringNeeds": return "dom-monitoring";
    default: return "";
  }
}

function slugify(str) {
  return String(str).toLowerCase().replace(/\s+/g, "-").replace(/[^\w-]/g, "");
}

function describeMed(med) {
  const rhythm =
    med.pillsPerDay >= 4 ? "frequent daily dosing" :
    med.pillsPerDay >= 2 ? "moderate daily dosing" :
    "a lighter daily dose";

  const timing =
    med.timingComplexity >= 4 ? "strict timing rules" :
    med.timingComplexity >= 2 ? "some timing coordination" :
    "flexible timing";

  const food =
    med.foodRestrictions >= 2 ? "often needs meal coordination" :
    med.foodRestrictions >= 1 ? "may need occasional meal coordination" :
    "has minimal food constraints";

  const effects =
    med.sideEffectSeverity >= 4 ? "a higher side-effect burden" :
    med.sideEffectSeverity >= 2 ? "a moderate side-effect burden" :
    "a lower side-effect burden";

  const monitoring =
    med.monitoringNeeds >= 3 ? "ongoing monitoring" :
    med.monitoringNeeds >= 1 ? "some monitoring" :
    "little routine monitoring";

  const domKey = dominantBurdenKey(med);
  const domLabel = burdenStyles[domKey]?.label || "Burden";

  return {
    domKey,
    domLabel,
    story: `This medication tends to involve ${rhythm} with ${timing}. It ${food}, and is associated with ${effects} plus ${monitoring}.`,
    tags: [
      `Dominant burden: ${domLabel}`,
      `Doses/day: ${med.pillsPerDay}`,
      `Timing: ${med.timingComplexity}/5`,
      `Food: ${med.foodRestrictions}/3`,
      `Effects: ${med.sideEffectSeverity}/5`,
      `Monitoring: ${med.monitoringNeeds}`
    ]
  };
}

//info panel
const infoBody = d3.select("#info-body");

function renderInfoEmpty() {
  infoBody.html(`
    <div class="info-empty">
      Select a medication to see details here. If multiple are selected, click a name to focus.
    </div>
  `);
}

function renderInfoPanel(selectedMeds, focusedMedName) {
  if (!selectedMeds.length) {
    renderInfoEmpty();
    return;
  }

  const conditions = Array.from(new Set(selectedMeds.map(m => m.condition)));
  const focused = selectedMeds.find(m => m.medication === focusedMedName) || selectedMeds[0];
  const d = describeMed(focused);

  const dominantClass = dominantTagClassFromKey(d.domKey);

  //tags
  const tagsHtml = d.tags.map((t, idx) => {
    if (idx === 0) {
      return `<span class="info-tag dominant ${dominantClass}">${t}</span>`;
    }
    return `<span class="info-tag">${t}</span>`;
  }).join("");

  infoBody.html(`
    <div class="info-med-name">${selectedMeds.length} medications selected</div>
    <div class="info-med-meta">${conditions.join(" • ")}</div>

    <div class="info-med-story">
      Click a medication name to focus. (Some shapes overlap.)
    </div>

    <div class="focus-list" id="focus-list"></div>

    <div class="info-divider"></div>

    <div class="info-med-name">${focused.medication}</div>
    <div class="info-med-meta">${focused.condition}</div>
    <div class="info-med-story">${d.story}</div>
    <div class="info-tags">
      ${tagsHtml}
    </div>
  `);

  d3.select("#focus-list")
    .selectAll("button")
    .data(selectedMeds, m => m.medication)
    .join("button")
    .attr("class", "focus-btn")
    .classed("active", m => m.medication === focused.medication)
    .text(m => m.medication)
    .on("click", (_e, m) => {
      focusedMedNameState = m.medication;
      update();
    });
}

//radar chart
const viewPad = 110;

const svg = d3.select("#radar-chart")
  .attr("viewBox", `${-viewPad} ${-viewPad} ${size.width + viewPad * 2} ${size.height + viewPad * 2}`)
  .style("overflow", "visible");

const chartGroup = svg.append("g")
  .attr("transform", `translate(${size.width / 2}, ${size.height / 2 + 10})`);

const radius = Math.min(size.width, size.height) / 2 - size.margin;
const angleSlice = (2 * Math.PI) / metrics.length;

const globalMax = d3.max(metrics, d => d.max);
const rScaleGlobal = d3.scaleLinear().domain([0, globalMax]).range([0, radius]);

const rScales = {};
metrics.forEach(m => {
  rScales[m.key] = d3.scaleLinear().domain([0, m.max]).range([0, radius]); // extrapolates if > max
});

const radarLine = d3.line()
  .x(d => d.x)
  .y(d => d.y)
  .curve(d3.curveLinearClosed);

function textWrap(text, width) {
  text.each(function () {
    const textSel = d3.select(this);
    const words = textSel.text().split(/\s+/).reverse();
    let word, line = [], lineNumber = 0;
    const lineHeight = 1.1;
    const y = textSel.attr("y");
    const dy = parseFloat(textSel.attr("dy")) || 0;

    let tspan = textSel.text(null).append("tspan")
      .attr("x", textSel.attr("x"))
      .attr("y", y)
      .attr("dy", dy + "em");

    while ((word = words.pop())) {
      line.push(word);
      tspan.text(line.join(" "));
      if (tspan.node().getComputedTextLength() > width) {
        line.pop();
        tspan.text(line.join(" "));
        line = [word];
        tspan = textSel.append("tspan")
          .attr("x", textSel.attr("x"))
          .attr("y", y)
          .attr("dy", ++lineNumber * lineHeight + dy + "em")
          .text(word);
      }
    }
  });
}

function drawGridAndAxes() {
  const ringValues = d3.range(1, globalMax + 1);

  chartGroup.selectAll(".grid-circle")
    .data(ringValues)
    .join("circle")
    .attr("class", "grid-circle")
    .attr("r", d => rScaleGlobal(d));

  //baseline (pills = 1 ring)
  chartGroup.append("circle")
    .attr("class", "pill-baseline")
    .attr("r", rScaleGlobal(1))
    .attr("stroke", "#2F2F2F")
    .attr("stroke-width", 1.8)
    .attr("fill", "none")
    .attr("opacity", 0.75);

  const axes = chartGroup.selectAll(".axis")
    .data(metrics)
    .join("g")
    .attr("class", "axis");

  axes.append("line")
    .attr("x1", 0).attr("y1", 0)
    .attr("x2", (_d, i) => rScaleGlobal(globalMax) * Math.cos(angleSlice * i - Math.PI / 2))
    .attr("y2", (_d, i) => rScaleGlobal(globalMax) * Math.sin(angleSlice * i - Math.PI / 2));

  const labelOffset = size.labelOffset ?? 60;

  axes.append("text")
    .attr("class", "axis-label")
    .attr("x", (_d, i) => (radius + labelOffset) * Math.cos(angleSlice * i - Math.PI / 2))
    .attr("y", (_d, i) => (radius + labelOffset) * Math.sin(angleSlice * i - Math.PI / 2))
    .attr("dy", "0.35em")
    .style("text-anchor", "middle")
    .text(d => d.label)
    .call(textWrap, 100);
}

drawGridAndAxes();

let medicationProfiles = [];
let selectedMedsState = [];
let focusedMedNameState = null;

//ui
function setupUI(conditions) {
  const chipWrap = d3.select("#condition-chips");
  const checkboxWrap = d3.select("#medication-checkboxes");
  const medToggle = d3.select("#medications-toggle");
  const panel = checkboxWrap;

  chipWrap.selectAll("button")
    .data(conditions)
    .join("button")
    .attr("class", "condition-chip")
    .text(d => d)
    .on("click", function (_event, condition) {
      const thisSel = d3.select(this);
      const isActive = thisSel.classed("active");

      d3.selectAll(".condition-chip").classed("active", false);
      checkboxWrap.selectAll("input").property("checked", false);

      if (!isActive) {
        thisSel.classed("active", true);

        const medsForCondition = medicationProfiles.filter(m => m.condition === condition);
        medsForCondition.forEach(med => {
          checkboxWrap.select(`#med-${slugify(med.medication)}`).property("checked", true);
        });

        selectedMedsState = medsForCondition;
      } else {
        selectedMedsState = [];
      }

      focusedMedNameState = selectedMedsState[0]?.medication ?? null;
      update();
    });

  checkboxWrap.selectAll("label")
    .data(medicationProfiles)
    .join("label")
    .html(d => {
      const id = `med-${slugify(d.medication)}`;
      return `<input type="checkbox" id="${id}" value="${d.medication}"> ${d.medication} · ${d.condition}`;
    });

  panel.classed("open", false).style("display", "none");
  medToggle.on("click", () => {
    const isOpen = panel.classed("open");
    panel.classed("open", !isOpen).style("display", !isOpen ? "block" : "none");
    medToggle.classed("open", !isOpen);
  });

  checkboxWrap.selectAll("input").on("change", function () {
    d3.selectAll(".condition-chip").classed("active", false);

    const picked = [];
    checkboxWrap.selectAll("input:checked").each(function () {
      const medName = this.value;
      const med = medicationProfiles.find(m => m.medication === medName);
      if (med) picked.push(med);
    });

    selectedMedsState = picked;

    if (!selectedMedsState.length) {
      focusedMedNameState = null;
    } else if (!focusedMedNameState || !selectedMedsState.some(m => m.medication === focusedMedNameState)) {
      focusedMedNameState = selectedMedsState[0].medication;
    }

    update();
  });

  renderInfoEmpty();
}

function update() {
  renderInfoPanel(selectedMedsState, focusedMedNameState);

  if (!selectedMedsState.length) {
    chartGroup.selectAll(".radar-area").remove();
    chartGroup.selectAll(".radar-point").remove();
    chartGroup.selectAll(".radar-aggregate").remove();
    return;
  }

  //Individual meds
  const radarData = selectedMedsState.map(med =>
    metrics.map((metric, i) => {
      const angle = angleSlice * i - Math.PI / 2;
      const value = +med[metric.key] || 0;
      const r = rScales[metric.key](value);
      return {
        x: r * Math.cos(angle),
        y: r * Math.sin(angle),
        medication: med.medication,
        condition: med.condition,
        key: metric.key
      };
    })
  );

  // sum polygon
  const aggregateData = metrics.map((metric, i) => {
    const summed = d3.sum(selectedMedsState, m => (+m[metric.key] || 0));
    const angle = angleSlice * i - Math.PI / 2;
    const r = rScales[metric.key](summed);
    return { x: r * Math.cos(angle), y: r * Math.sin(angle) };
  });


  const areas = chartGroup.selectAll(".radar-area")
    .data(radarData, d => d[0].medication);

  areas.join(
    enter => enter.append("path")
      .attr("class", "radar-area")
      .attr("fill", d => {
        const medObj = selectedMedsState.find(m => m.medication === d[0].medication);
        return medObj ? colorForMedication(medObj) : "#6B7280";
      })
      .attr("stroke", d => {
        const medObj = selectedMedsState.find(m => m.medication === d[0].medication);
        return medObj ? colorForMedication(medObj) : "#6B7280";
      })
      .attr("stroke-dasharray", d => {
        const medObj = selectedMedsState.find(m => m.medication === d[0].medication);
        return medObj ? dashForMedication(medObj) : null;
      })
      .attr("fill-opacity", d => (d[0].medication === focusedMedNameState ? 0.45 : 0.045))
      .attr("stroke-opacity", d => (d[0].medication === focusedMedNameState ? 1 : 0.20))
      .attr("stroke-width", 2.0)
      .attr("d", radarLine)
      .style("opacity", 0)
      .on("click", (event, d) => {
        focusedMedNameState = d[0].medication;
        d3.select(event.currentTarget).raise();
        update();
      })
      .transition().duration(300).style("opacity", 1),

    updateSel => updateSel
      .attr("stroke-dasharray", d => {
        const medObj = selectedMedsState.find(m => m.medication === d[0].medication);
        return medObj ? dashForMedication(medObj) : null;
      })
      .attr("fill-opacity", d => (d[0].medication === focusedMedNameState ? 0.45 : 0.045))
      .attr("stroke-opacity", d => (d[0].medication === focusedMedNameState ? 1 : 0.20))
      .transition().duration(300)
      .attr("d", radarLine),

    exit => exit.transition().duration(200).style("opacity", 0).remove()
  );

  chartGroup.selectAll(".radar-aggregate")
    .data([aggregateData])
    .join("path")
    .attr("class", "radar-aggregate")
    .attr("d", radarLine)
    .attr("fill", "none")
    .attr("stroke", "rgba(255,255,255,0.75)")
    .attr("stroke-width", 2.2)
    .attr("stroke-dasharray", "6,4")
    .attr("stroke-linejoin", "round")
    .attr("opacity", 0.95)
    .style("pointer-events", "none");

  //Points
  const flatPoints = radarData.flat();
  const points = chartGroup.selectAll(".radar-point")
    .data(flatPoints, d => `${d.medication}-${d.key}`);

  points.join(
    enter => enter.append("circle")
      .attr("class", "radar-point")
      .attr("r", 3.6)
      .attr("cx", d => d.x)
      .attr("cy", d => d.y)
      .attr("fill", "#ffffff")
      .attr("stroke", d => {
        const medObj = selectedMedsState.find(m => m.medication === d.medication);
        return medObj ? colorForMedication(medObj) : "#6B7280";
      })
      .attr("stroke-width", 1.5)
      .style("opacity", d => (d.medication === focusedMedNameState ? 1 : 0.55))
      .on("click", (_event, d) => {
        focusedMedNameState = d.medication;
        update();
      }),

    updateSel => updateSel
      .transition().duration(250)
      .attr("cx", d => d.x)
      .attr("cy", d => d.y)
      .style("opacity", d => (d.medication === focusedMedNameState ? 1 : 0.55)),

    exit => exit.transition().duration(200).style("opacity", 0).remove()
  );

  chartGroup.selectAll(".radar-area")
    .filter(d => d[0].medication === focusedMedNameState)
    .raise();
  chartGroup.selectAll(".radar-point").raise();
}

//load data
(async function init() {
  const raw = await d3.csv("medication_regimen_dataset.csv", d3.autoType);

  medicationProfiles = raw.map(d => ({
    medication: d.medication,
    condition: d.condition,
    pillsPerDay:        +d["Pills/Doses per day"],
    timingComplexity:   +d["Timing Complexity"],
    foodRestrictions:   +d["Food restrictions"],
    sideEffectSeverity: +d["Side-effect Severity"],
    monitoringNeeds:    +d["Monitoring Needs"]
  }));

  const conditions = Array.from(new Set(medicationProfiles.map(d => d.condition)));
  setupUI(conditions);
  update();
})();
