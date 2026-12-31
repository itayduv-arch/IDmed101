'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const window={};const loaded=[];
const re=/<script\s+src="\.\/([^"?]+\.js)(?:\?[^"]*)?"\s*><\/script>/g;
let m;while((m=re.exec(html))!==null){
 const p=path.join(root,m[1]);assert(fs.existsSync(p),'Missing bank '+m[1]);
 vm.runInNewContext(fs.readFileSync(p,'utf8'),{window,console,document:{addEventListener(){}}},{filename:m[1]});
 loaded.push(m[1]);
}
const qStart=html.indexOf('const questions={'),qEnd=html.indexOf('function defaultState()',qStart);
assert(qStart>=0&&qEnd>qStart);
const questions=new Function('window',html.slice(qStart,qEnd)+'; return questions;')(window);
const all=questions.quantitative,ids=new Set();
assert(all.length>=419,'All current quantitative bank files must be loaded');
for(const q of all){assert(!ids.has(q.id),'Duplicate ID: '+q.id);ids.add(q.id);}
const fmtStart=html.indexOf('function formatMathHtml(input){'),fmtEnd=html.indexOf('function localDateKey(',fmtStart);
const formatMathHtml=new Function(html.slice(fmtStart,fmtEnd)+';return formatMathHtml;')();
function simplify(s){return String(s).replace(/<(?:span|bdi)\b[^>]*>/g,'').replace(/<\/(?:span|bdi)>/g,'');}
const bad=[];let fields=0,superFields=0,eligible=0,badOptions=0;
for(const q of all){
 for(const [label,value] of [['prompt',q.prompt],['explanation',q.explanation],...q.answers.map((a,i)=>['answer '+i,a])]){
   fields++; const before=String(value),after=formatMathHtml(value);
   if((before.match(/<sup>/g)||[]).length!==(before.match(/<\/sup>/g)||[]).length)bad.push(q.id+':'+label+': original superscript mismatch');
   if(before.includes('<sup>'))superFields++;
   if(simplify(before)!==simplify(after))bad.push(q.id+':'+label+': formatter changed the mathematical content');
   const spanCount=(after.match(/<span\b/g)||[]).length-(after.match(/<\/span>/g)||[]).length;
   if(spanCount)bad.push(q.id+':'+label+': unbalanced LTR wrappers');
   if(/<\/span><sup>/.test(after))bad.push(q.id+':'+label+': base/exponent separated');
   if(/[\uE000-\uF8FF]/.test(after))bad.push(q.id+':'+label+': unreplaced placeholder');
 }
 if(q.answers.length!==4||new Set(q.answers.map(String)).size!==4||q.correct<0||q.correct>3)badOptions++;
}
assert.deepEqual(bad,[],'Full corpus math formatting errors: '+bad.slice(0,15).join('; '));
for(const [src,frag] of [
 ['x²','<span class="math-ltr" dir="ltr">x²</span>'],
 ['2³','<span class="math-ltr" dir="ltr">2³</span>'],
 ['√48','<span class="math-ltr" dir="ltr">√48</span>'],
 ['(−3)²','<span class="math-ltr" dir="ltr">(−3)²</span>'],
 ['(−3)² − (−3²)','<span class="math-ltr" dir="ltr">(−3)² − (−3²)</span>'],
 ['√75 − √27','<span class="math-ltr" dir="ltr">√75 − √27</span>'],
 ['3x−5>10','<span class="math-ltr" dir="ltr">3x−5>10</span>'],
 ['(4^3)^(1/2)','<span class="math-ltr" dir="ltr">(4^3)^(1/2)</span>']
])assert(formatMathHtml(src).includes(frag),'RTL formula isolation error for '+src);
const auditStart=html.indexOf('const SIMPLE_FOUNDATION_IDS='),auditEnd=html.indexOf('function adaptiveKey(',auditStart);
const {auditedExamPool,foundationPool}=new Function('questions',html.slice(auditStart,auditEnd)+'; return {auditedExamPool,foundationPool};')(questions);
const eligibleQuant=auditedExamPool('quantitative'),foundations=foundationPool();
eligible=eligibleQuant.length;
assert(eligible>=100,'Enough realistic questions for the daily bank');
assert(eligibleQuant.every(q=>q.answers.length===4&&new Set(q.answers.map(String)).size===4),'Malformed item leaked into exam pool');
assert(foundations.every(q=>q.answers.length===4&&new Set(q.answers.map(String)).size===4),'Malformed item leaked into fundamentals');
assert(!eligibleQuant.some(q=>/^qg\d+$|^cq\d+$/.test(q.id)),'Bare calculation templates must not be selected as exam questions');
const expected={
'ts21-01':'לא השתנה','ts21-02':'28.57% בקירוב','ts21-03':'19%','ts21-04':'32','ts21-05':'15',
'ts21-06':'72','ts21-07':'2','ts21-08':'20%','ts21-09':'2 שעות','ts21-10':'3',
'ts21-11':'30','ts21-12':'18','ts21-13':'2','ts21-14':'12','ts21-15':'9',
'ts21-16':'2','ts21-17':'2√3','ts21-18':'14','ts21-19':'58','ts21-20':'11/36',
'ts21-21':'10','ts21-22':'44%','ts21-23':'לא השתנה','ts21-24':'36','ts21-25':'1,200',
'ts21-26':'1,200','ts21-27':'25%'
};
for(const [id,answer] of Object.entries(expected)){
 const q=all.find(q=>q.id===id);assert(q,id+' not loaded');
 assert.equal(q.answers[q.correct],answer,'Wrong expected answer for '+id);
 assert(q.strategy&&q.strategy.length>=30,'No specific method for '+id);
 assert(q.fastSteps?.length>=2,'No worked steps for '+id);
 assert(q.whenToUse&&q.whenToUse.length>=15,'No recognition cue for '+id);
 assert(q.trap&&q.trap.length>=15,'No explanation of a typical pitfall for '+id);
 assert(eligibleQuant.includes(q),'Shortcut question accidentally excluded: '+id);
}
// Percentage growth: original question plus eleven distinct practice variations.
const growthExpected={"pg1228-01":"81","pg1228-02":"4","pg1228-03":"3.5","pg1228-04":"2.25","pg1228-05":"15","pg1228-06":"1.75","pg1228-07":"1.125","pg1228-08":"500%","pg1228-09":"175%","pg1228-10":"4.5","pg1228-11":"200 ש״ח","pg1228-12":"0.65"};
for(const [id,answer] of Object.entries(growthExpected)){
 const q=all.find(q=>q.id===id);assert(q,id+' not loaded');
 assert.equal(q.answers[q.correct],answer,'Wrong percentage growth answer for '+id);
 assert.equal(q.topic,'אחוזים');
 assert(q.fastSteps?.length>=2&&q.strategy&&q.trap&&q.whenToUse,'Missing shortcut details for '+id);
 assert(eligibleQuant.includes(q),'Percentage question excluded: '+id);
}
assert.deepEqual(Array.from(all.find(q=>q.id==='pg1228-01').answers),['80','81','200','800'],'Original answer choices preserved');
// Digit parity: submitted question and eleven practice variants.
const parityExpected={"dp1229-01":"50","dp1229-02":"8","dp1229-03":"108","dp1229-04":"256","dp1229-05":"24","dp1229-06":"60","dp1229-07":"60","dp1229-08":"30","dp1229-09":"540","dp1229-10":"144","dp1229-11":"20","dp1229-12":"36"};
for(const [id,answer] of Object.entries(parityExpected)){
 const q=all.find(q=>q.id===id);assert(q,id+' not loaded');
 assert.equal(q.answers[q.correct],answer,'Wrong digit parity answer for '+id);
 assert.equal(q.topic,'קומבינטוריקה');
 assert(q.fastSteps?.length>=2&&q.strategy&&q.trap&&q.whenToUse,'Missing shortcut details for '+id);
 assert(eligibleQuant.includes(q),'Digit parity question excluded: '+id);
}
assert.deepEqual(Array.from(all.find(q=>q.id==='dp1229-01').answers),['5!','4!','50','125'],'Original choices preserved');
// Original negative powers comparison; no practice variants added.
const neg=all.filter(q=>q.id==='negpow1230-01');
assert.equal(neg.length,1);const originalNeg=neg[0];
assert.equal(originalNeg.topic,'חזקות ושורשים');
assert.deepEqual(Array.from(originalNeg.answers).map(simplify),['x<sup>4</sup>','x + 2','12x','לא ניתן לדעת']);
assert.equal(originalNeg.correct,3);
assert(eligibleQuant.includes(originalNeg));
assert(originalNeg.strategy&&originalNeg.fastSteps.length===2&&originalNeg.trap&&originalNeg.whenToUse);
const values=x=>[x**4,x+2,12*x];
const largest=x=>values(x).indexOf(Math.max(...values(x)));
assert.equal(largest(-2),0);assert.equal(largest(-0.5),1);
// Original factorial units digit question, no variants.
const fact1231=all.filter(q=>q.id==='fact1231-01');
assert.equal(fact1231.length,1);const originalFact=fact1231[0];
assert.equal(originalFact.topic,'עצרת');
assert.deepEqual(Array.from(originalFact.answers),['0','2','7','4']);
assert.equal(originalFact.correct,0);
assert(eligibleQuant.includes(originalFact));
assert(originalFact.strategy&&originalFact.fastSteps.length===2&&originalFact.trap&&originalFact.whenToUse);
let units=1;for(let i=1;i<=2027;i++)units=(units*i)%10;
assert.equal(String(units),originalFact.answers[originalFact.correct]);
const notes=window.PSYCHO101_SHORT_METHODS_20261021;
assert(Object.keys(notes).length>=30,'Existing question tips are required');
for(const id of Object.keys(notes)){
 const q=all.find(q=>q.id===id);
 assert(q,'Bad annotated ID '+id);
 assert(q.fastSteps?.length>=2&&q.whenToUse,'Annotation must be visible: '+id);
}
const specific=eligibleQuant.filter(q=>q.fastSteps?.length>=2);
assert(specific.length>=50,'At least 50 eligible questions should have concrete fast solutions');
console.log('PASS full quantitative audit: '+all.length+' questions, '+fields+' rendered fields, '+superFields+' superscript fields; '+eligible+' exam questions, '+foundations.length+' valid foundations; '+badOptions+' excluded duplicate-choice templates; '+specific.length+' exam problems with numeric fast steps; '+Object.keys(expected).length+' checked original answers.');

