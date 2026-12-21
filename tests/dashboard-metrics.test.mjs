import {test} from 'node:test';
import assert from 'node:assert/strict';
import {languageCourseProgress,normalizeCourse,writingTotals,wordsIn} from '../supabase/functions/isomo-api/dashboardMetrics.mjs';

test('count writing only, excluding report headers, and calculate pace from timed attempts only',()=>{
 assert.equal(wordsIn('First response:\nI can write.\n\nFollow-up response:\nWell-written work isn’t easy.'),7);
 const metrics=writingTotals([{items:[{area:'Writing',response:'I can write.',writingSeconds:60},{area:'Writing',response:'Historic untimed entry'},{area:'Reading',response:'Do not count this'}]}],[{details:'{"words":30,"seconds":300}'},{details:'not-json'},{details:'{"words":4,"seconds":0}'}]);
 assert.deepEqual(metrics,{words:40,timedWords:33,seconds:360,pace:330});
 assert.equal(writingTotals([{items:[{area:'Writing',response:'Old response'}]}],[]).pace,null);
});

test('course plan only accepts explicit verified outcomes, unique labels and valid deadline/links',()=>{
 const draft={title:'Research writing',pathway:'Academic preparation',outcomes:[{title:'Use sources',verified:true},{title:'Revise a paragraph',verified:'true'}],due_date:'2027-01-10',word_target:500,destination:'Learning library'};
 const result=normalizeCourse(draft);
 assert.deepEqual(result.outcomes,[{title:'Use sources',verified:true},{title:'Revise a paragraph',verified:false}]);
 assert.equal(result.word_target,500);
 assert.equal(normalizeCourse({...draft,due_date:'2027-02-30'}),null);
 assert.equal(normalizeCourse({...draft,outcomes:[{title:'Use sources'},{title:'use sources'}]}),null);
 assert.equal(normalizeCourse({...draft,portfolio_title:'Essay',portfolio_url:'javascript:alert(1)'}),null);
 assert.equal(normalizeCourse({...draft,word_target:-1}),null);
});

test('language completion counts distinct completed levels and finds the first unfinished level',()=>{
 const courses=languageCourseProgress({'fr:1':[{score:20},{score:30}],'fr:3':[{score:10}],'fr:2':[],'fr:101':[{score:90}]});
 assert.deepEqual(courses.find(c=>c.code==='fr'),{code:'fr',title:'French',completed:2,total:100,nextLevel:2});
 assert.equal(courses.find(c=>c.code==='sw').completed,0);
});
