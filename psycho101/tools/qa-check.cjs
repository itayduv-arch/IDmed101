#!/usr/bin/env node
"use strict";
// Lean Swarm: deterministic structural checks only. Never evaluate bank code.
// Run: node psycho101/tools/qa-check.cjs <bank.js> [more banks...]
// Semantic correctness, ambiguity, grammar and plausible distractors require editorial review.
const fs = require("node:fs");
function parseBank(source) {
  const v=source.match(/window\.PSYCHO101_TIME_ATTACK_WORDS\s*=\s*(\[[\s\S]*\])\s*;\s*\}\)\(\);\s*$/);
  if(v) return {kind:"vocabulary",rows:JSON.parse(v[1])};
  const q=source.match(/window\.PSYCHO101_VERBAL_[A-Za-z0-9_]+\s*=\s*(\{[\s\S]*\})\s*;\s*$/);
  if(q){const obj=JSON.parse(q[1]);if(Array.isArray(obj.verbal))return {kind:"verbal",rows:obj.verbal};}
  throw new Error("Unsupported JSON bank format; do not execute source code.");
}
function validateBank(bank) {
  const {kind,rows}=bank;
  if(!Array.isArray(rows))throw new Error("Bank must contain an array.");
  const issues=[],seen=new Set(),prompts=new Set(),positions=[0,0,0,0];
  const norm=x=>typeof x==="string"?x.normalize("NFC").trim().replace(/\s+/g," "):"";
  for(const [i,r] of rows.entries()){
    if(!r||typeof r!=="object"){issues.push({id:i,check:"invalid_row"});continue;}
    const id=r.id??i,add=check=>issues.push({id,check});
    if(r.id==null||seen.has(String(r.id)))add("missing_or_duplicate_id");seen.add(String(r.id));
    if(!norm(r.prompt))add("missing_prompt");
    else if(prompts.has(norm(r.prompt)))add("duplicate_prompt");
    prompts.add(norm(r.prompt));
    const options=kind==="vocabulary"?r.choices:r.answers;
    if(!Array.isArray(options)||options.length!==4||options.some(x=>!norm(x)))add("four_nonempty_options");
    else if(new Set(options.map(norm)).size!==4)add("duplicate_options");
    if(kind==="vocabulary"){
      const correct=Array.isArray(options)?options.map(norm).reduce((acc,x,j)=>x===norm(r.definition)?acc.concat(j):acc,[]):[];
      if(!norm(r.definition)||correct.length!==1)add("definition_must_match_one_option");
      else positions[correct[0]]++;
      if(!norm(r.answer)||!Array.isArray(r.accepted)||!r.accepted.map(norm).includes(norm(r.answer)))add("accepted_answer_missing");
      if(!norm(r.word)||!norm(r.example))add("missing_word_or_example");
    }else{
      if(!Number.isInteger(r.correct)||r.correct<0||r.correct>3)add("invalid_correct_index");else positions[r.correct]++;
      if(!Array.isArray(r.answerExplanations)||r.answerExplanations.length!==4||r.answerExplanations.some(x=>!norm(x)))add("missing_option_explanations");
      if(!norm(r.explanation)||!norm(r.strategy)||!norm(r.trap))add("missing_explanation_strategy_or_trap");
      if(!Number.isInteger(r.difficulty)||r.difficulty<1||r.difficulty>5)add("invalid_difficulty");
    }
  }
  return {kind,count:rows.length,positions,issues};
}
function selfTest(){
  const row={id:"test",prompt:"p",answers:["a","b","c","d"],correct:1,answerExplanations:["a","b","c","d"],explanation:"e",strategy:"s",trap:"t",difficulty:3};
  const good=validateBank({kind:"verbal",rows:[row]});
  const bad=validateBank({kind:"verbal",rows:[{...row,answers:["a","a","c","d"],correct:7,answerExplanations:["a"],difficulty:9},row]});
  const expected=["duplicate_options","invalid_correct_index","missing_option_explanations","invalid_difficulty","missing_or_duplicate_id","duplicate_prompt"];
  if(good.issues.length||!expected.every(x=>bad.issues.some(i=>i.check===x)))throw new Error("Self-test failed");
  return {passed:true,negative_checks:expected.length};
}
if (require.main === module) {
  const paths = process.argv.slice(2);
  const reports = [];
  try {
    const self = selfTest();
    for (const path of paths) reports.push({path,...validateBank(parseBank(fs.readFileSync(path,"utf8")))});
    console.log(JSON.stringify({self_test:self,reports},null,2));
    if (!paths.length || reports.some(r=>r.issues.length)) process.exitCode=1;
  } catch (e) {
    console.error(String(e.message || e));
    process.exitCode=1;
  }
}
module.exports={parseBank,validateBank,selfTest};
