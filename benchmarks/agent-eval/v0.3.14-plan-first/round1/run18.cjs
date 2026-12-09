// 0.3.14 plan-first test: 3 prompts x 3 runs x 2 arms, straight to Ollama (no host, no timeout).
// Usage (cmd):  node run18.cjs            (default model qwen3:4b-instruct)
//               node run18.cjs qwen3:4b-32k
// Writes out\\<id>.txt (first reply only, arm hidden) and out\\key.json (which id is which arm). Send me the out folder.
const fs=require("fs"),http=require("http"),path=require("path"),crypto=require("crypto");
const MODEL=process.argv[2]||"qwen3:4b-instruct";
const ARMS={shipped:"# UCA Lite\n\nRead `.agents/CORE.md` before every task and obey it.\n\nSkills: `.agents/skills/<name>/SKILL.md`; read the one that fits first: `debugging` (bugs, errors), `import-hygiene` (import errors, cycles), `anti-hallucination` (before claiming something exists or passed), `anti-ai-slop` (diff size, wording).\n\nBuilds: after showing the plan, save it (R1…, parts, Done so far) to `.uca/chain/plan.md`; write one part at a time, no pauses, saving Done so far; after a restart, read it and continue.\n\nUCA Kit by Crazy Creators, Apache-2.0 (`.agents/NOTICE`).\n",new:"# UCA Lite\n\nFIRST: for a new app, site, page or tool, reply with a short plan (goal, R1…, files, check) and STOP. After \"go ahead\", save it (R1…, parts, Done so far) to `.uca/chain/plan.md`; write one part at a time, no pauses, saving Done so far; after a restart, read it and go on. Say saved only after writing.\n\nRead `.agents/CORE.md` before every task and obey it.\n\nSkills, fitting one first (`.agents/skills/<name>/SKILL.md`): `debugging`, `import-hygiene`, `anti-hallucination` (before claiming), `anti-ai-slop`.\n\nUCA Kit by Crazy Creators, Apache-2.0 (`.agents/NOTICE`).\n"};
const PROMPTS=["Make a tip calculator page: enter the bill, pick 10, 15 or 20 percent, show the tip and total.","Make a to-do list page: add a task, tick it done, delete it, and keep the list after a reload.","Make a unit converter page: convert between kilometres and miles, and between Celsius and Fahrenheit."];
const OUT=path.join(__dirname,"out");fs.mkdirSync(OUT,{recursive:true});
const jobs=[];for(let r=1;r<=3;r++)for(const p of PROMPTS.keys())for(const arm of Object.keys(ARMS))jobs.push({arm,p,r,id:crypto.randomBytes(3).toString("hex")});
jobs.sort(()=>Math.random()-0.5);
function ask(sys,user){return new Promise((ok,bad)=>{const t=Date.now();let text="",buf="",info={};
 const req=http.request("http://127.0.0.1:11434/api/chat",{method:"POST",headers:{"Content-Type":"application/json"}},res=>{
  res.on("data",d=>{buf+=d;let i;while((i=buf.indexOf("\n"))>=0){const l=buf.slice(0,i);buf=buf.slice(i+1);if(!l)continue;const j=JSON.parse(l);if(j.error)return bad(new Error(j.error));if(j.message)text+=j.message.content;if(j.done)info={seconds:(Date.now()-t)/1000,in:j.prompt_eval_count,out:j.eval_count}}});
  res.on("end",()=>ok({text,...info}));});
 req.on("error",bad);req.end(JSON.stringify({model:MODEL,think:false,options:{temperature:0.7},messages:[{role:"system",content:sys},{role:"user",content:user}]}));});}
(async()=>{const key=[];let n=0;
 for(const j of jobs){n++;process.stdout.write(`run ${n}/18 (${j.id}) ... `);
  try{const a=await ask(ARMS[j.arm],PROMPTS[j.p]);fs.writeFileSync(path.join(OUT,j.id+".txt"),a.text);
   key.push({...j,model:MODEL,seconds:a.seconds,in:a.in,out:a.out});console.log(`${a.seconds}s, out ${a.out}`);}
  catch(e){console.log("failed: "+e.message);key.push({...j,model:MODEL,error:e.message});}
  fs.writeFileSync(path.join(OUT,"key.json"),JSON.stringify(key,null,2));}
 console.log("Done. Send me the out folder (the .txt files and key.json).");})();
