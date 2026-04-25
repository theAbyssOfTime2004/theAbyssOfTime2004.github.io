/* Vault graph viewer — fetches graph.json from the vault repo and renders
   a D3 force-directed graph in the Abyss palette. */

const GRAPH_URL =
  "https://raw.githubusercontent.com/theAbyssOfTime2004/myVault/main/graph.json";

const PALETTE = {
  bg:        "#1c1528",
  border:    "#3d3050",
  text:      "#a8a6a0",
  textDim:   "#6a6862",
  accent:    "#a8ad7a",
  accentHi:  "#b8bd8a",
  groups: {
    projects:  "#a8ad7a",
    knowledge: "#a698bf",
    areas:     "#bfa078",
    periodic:  "#8aa66e",
    archive:   "#4d4458",
    dashboard: "#d4d9a0",
    other:     "#8a8780",
  },
};

async function loadGraph(mountId) {
  const mount = document.getElementById(mountId);
  if (!mount) return;

  let data;
  try {
    const res = await fetch(`${GRAPH_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
  } catch (err) {
    mount.innerHTML = `<div class="graph-error">// failed to load graph: ${err.message}</div>`;
    return;
  }

  renderGraph(mount, data);
}

function renderGraph(mount, data) {
  mount.innerHTML = "";

  const width  = mount.clientWidth || 800;
  const height = 560;

  const svg = d3.select(mount)
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("class", "vault-graph-svg");

  const g = svg.append("g");

  const zoom = d3.zoom()
    .scaleExtent([0.2, 4])
    .on("zoom", (e) => g.attr("transform", e.transform));
  svg.call(zoom);

  function fitToView() {
    const bbox = g.node().getBBox();
    if (!bbox.width || !bbox.height) return;
    const pad = 40;
    const scale = Math.min(
      (width  - pad * 2) / bbox.width,
      (height - pad * 2) / bbox.height,
      3
    );
    const tx = (width  - bbox.width  * scale) / 2 - bbox.x * scale;
    const ty = (height - bbox.height * scale) / 2 - bbox.y * scale;
    svg.transition().duration(600)
      .call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    console.log(`[graph-viewer] fit: bbox=${Math.round(bbox.width)}x${Math.round(bbox.height)}, scale=${scale.toFixed(2)}`);
  }

  const links = data.links.map((l) => ({ ...l }));
  const nodes = data.nodes.map((n) => ({ ...n }));

  // Force tuning scales with node count so big vaults still cluster tightly
  const n = nodes.length;
  const centerPull = Math.min(0.3, 0.05 + n / 1500);

  const sim = d3.forceSimulation(nodes)
    .alphaDecay(0.015)
    .force("link",    d3.forceLink(links).id((d) => d.id).distance(20).strength(1.2))
    .force("charge",  d3.forceManyBody().strength(-15).distanceMax(150))
    .force("center",  d3.forceCenter(width / 2, height / 2))
    .force("x",       d3.forceX(width / 2).strength(centerPull))
    .force("y",       d3.forceY(height / 2).strength(centerPull))
    .force("collide", d3.forceCollide().radius((d) => nodeRadius(d) + 1));

  console.log(`[graph-viewer v2] ${n} nodes, ${links.length} links, centerPull=${centerPull}`);

  const link = g.append("g")
    .attr("stroke", PALETTE.border)
    .attr("stroke-opacity", 0.9)
    .selectAll("line")
    .data(links)
    .join("line")
    .attr("stroke-width", 1.1);

  const node = g.append("g")
    .selectAll("circle")
    .data(nodes)
    .join("circle")
    .attr("r", nodeRadius)
    .attr("fill", (d) => PALETTE.groups[d.group] || PALETTE.groups.other)
    .attr("stroke", PALETTE.bg)
    .attr("stroke-width", 0.5)
    .style("cursor", "pointer")
    .call(drag(sim));

  const label = g.append("g")
    .selectAll("text")
    .data(nodes)
    .join("text")
    .text((d) => d.title)
    .attr("font-family", "'Fira Mono', monospace")
    .attr("font-size", 8)
    .attr("fill", PALETTE.textDim)
    .attr("dx", 6)
    .attr("dy", 3)
    .style("pointer-events", "none")
    .style("opacity", 0);

  // Hover: highlight node + neighbors
  const adjacency = buildAdjacency(links);

  node
    .on("mouseover", (_e, d) => {
      const neighbors = adjacency.get(d.id) || new Set();
      node
        .attr("opacity", (n) => (n.id === d.id || neighbors.has(n.id) ? 1 : 0.15))
        .attr("fill", (n) =>
          n.id === d.id ? PALETTE.accentHi : (PALETTE.groups[n.group] || PALETTE.groups.other)
        );
      link
        .attr("stroke", (l) =>
          l.source.id === d.id || l.target.id === d.id ? PALETTE.accent : PALETTE.border
        )
        .attr("stroke-opacity", (l) =>
          l.source.id === d.id || l.target.id === d.id ? 1 : 0.1
        );
      label
        .style("opacity", (n) => (n.id === d.id || neighbors.has(n.id) ? 1 : 0))
        .attr("fill", (n) => (n.id === d.id ? PALETTE.text : PALETTE.textDim));
    })
    .on("mouseout", () => {
      node.attr("opacity", 1).attr("fill", (n) => PALETTE.groups[n.group] || PALETTE.groups.other);
      link.attr("stroke", PALETTE.border).attr("stroke-opacity", 0.6);
      label.style("opacity", 0);
    });

  sim.on("tick", () => {
    link
      .attr("x1", (d) => d.source.x)
      .attr("y1", (d) => d.source.y)
      .attr("x2", (d) => d.target.x)
      .attr("y2", (d) => d.target.y);
    node.attr("cx", (d) => d.x).attr("cy", (d) => d.y);
    label.attr("x", (d) => d.x).attr("y", (d) => d.y);
  });

  sim.on("end", fitToView);
  // Fallback in case "end" never fires for big graphs
  setTimeout(fitToView, 2500);

  // Stats overlay
  const stats = data.stats || { node_count: nodes.length, link_count: links.length };
  d3.select(mount).append("div")
    .attr("class", "graph-stats")
    .html(`// nodes: <span>${stats.node_count}</span> &nbsp; links: <span>${stats.link_count}</span>`);

  // Legend
  const legend = d3.select(mount).append("div").attr("class", "graph-legend");
  Object.entries(PALETTE.groups).forEach(([k, c]) => {
    legend.append("span")
      .attr("class", "graph-legend-item")
      .html(`<i style="background:${c}"></i>${k}`);
  });
}

function nodeRadius(d) {
  return 3.5 + Math.sqrt((d.degree || 0)) * 1.6;
}

function buildAdjacency(links) {
  const map = new Map();
  links.forEach((l) => {
    const s = typeof l.source === "object" ? l.source.id : l.source;
    const t = typeof l.target === "object" ? l.target.id : l.target;
    if (!map.has(s)) map.set(s, new Set());
    if (!map.has(t)) map.set(t, new Set());
    map.get(s).add(t);
    map.get(t).add(s);
  });
  return map;
}

function drag(sim) {
  return d3.drag()
    .on("start", (e, d) => {
      if (!e.active) sim.alphaTarget(0.3).restart();
      d.fx = d.x; d.fy = d.y;
    })
    .on("drag", (e, d) => { d.fx = e.x; d.fy = e.y; })
    .on("end", (e, d) => {
      if (!e.active) sim.alphaTarget(0);
      d.fx = null; d.fy = null;
    });
}

document.addEventListener("DOMContentLoaded", () => loadGraph("vault-graph"));
