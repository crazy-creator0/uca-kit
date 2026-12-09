"use strict";
// A small booking site for the page-check tests: a student books on one device, the owner sees it on another.
const http = require("node:http");
const bookings = [];
const page = (title, body) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>${title}</title></head><body>${body}</body></html>`;
const STUDENT = page("Book", `<h1>Morning flow</h1>
<form id="book"><label for="name">Your name</label><input id="name" required><label for="day">Day</label><input id="day" type="date">
<button id="go">Book a spot</button></form><p id="msg"></p><div id="wide" style="width:100px">ok</div>
<script>
book.onsubmit = async (e) => { e.preventDefault();
  const r = await fetch("/api/book", { method: "POST", body: JSON.stringify({ name: document.getElementById("name").value, day: document.getElementById("day").value }) });
  msg.textContent = r.ok ? "Booked for " + document.getElementById("day").value : "Failed"; };
if (location.hash === "#boom") { console.error("planted console error"); setTimeout(() => missingFn(), 0); }
if (location.hash === "#wide") wide.style.width = "3000px";
if (location.hash === "#refused") fetch("/api/full");
if (location.hash === "#missing") { const tag = document.createElement("script"); tag.src = "/missing.js"; document.head.append(tag); }
if (location.hash === "#late") setTimeout(() => { msg.textContent = "Booked later"; }, 1200);
if (location.hash === "#clipped") { wide.style.width = "3000px"; document.body.style.overflowX = "clip"; }
</script>`);
const OWNER = page("Owner", `<h1>Roster</h1><ul id="list"></ul><button id="cancel">Cancel class</button><p id="note"></p>
<script>
fetch("/api/bookings").then(r => r.json()).then(all => { for (const b of all) { const li = document.createElement("li"); li.textContent = b.name + " " + b.day; list.append(li); } });
cancel.onclick = () => { const why = prompt("Why?"); if (confirm("Sure?")) note.textContent = "Cancelled: " + why; };
</script>`);
http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/api/book") {
    let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => { bookings.push(JSON.parse(body)); res.end("{}"); });
  } else if (req.url === "/api/bookings") { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(bookings)); }
  else if (req.url === "/api/full") { res.statusCode = 409; res.end("full"); }
  else if (req.url === "/missing.js") { res.statusCode = 404; res.end("no"); }
  else if (req.url === "/owner") res.end(OWNER);
  else if (req.url === "/") res.end(STUDENT);
  else { res.statusCode = 404; res.end("no"); }
}).listen(Number(process.argv[2] || 0), "127.0.0.1", function () { console.log(this.address().port); });
