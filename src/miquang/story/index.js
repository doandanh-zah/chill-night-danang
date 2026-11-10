// Pure round-setup data: where each player starts and which part of the story
// each shrine holds. Clues are presentation only: no authority, cash or items.
const shuffled=(list,rng)=>{const out=[...list];for(let i=out.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;};
export const SPAWN_LIMITS=Object.freeze({teamRadius:450});
// Everyone starts apart but on a walkable stretch of the same part of town.
export function assignPlayerSpawns({points,count,rng}){
 if(!points?.length)return[];
 const [first,...rest]=shuffled(points,rng),near=rest.filter(p=>Math.hypot(p.x-first.x,p.z-first.z)<=SPAWN_LIMITS.teamRadius),far=rest.filter(p=>!near.includes(p)).sort((a,b)=>Math.hypot(a.x-first.x,a.z-first.z)-Math.hypot(b.x-first.x,b.z-first.z)),order=[first,...near,...far];
 return Array.from({length:count},(_,i)=>order[i%order.length]);
}
// Vietnamese first; no fragment alone says what the team must do.
export const STORY_FRAGMENTS=Object.freeze([
 {id:'promise',vi:'Rằm năm ấy có người hẹn mang cho tôi một tô. Tôi vẫn đứng đợi trước đầu con rồng.',en:'That full moon someone promised to bring me a bowl. I am still waiting before the dragon\'s head.'},
 {id:'broth',vi:'Không phải canh đâu. Nước chỉ xâm xấp mặt tô, ngọt từ tôm với thịt heo, nêm cho vừa.',en:'It is no soup. Broth barely over the noodles, sweet from shrimp and pork, seasoned right.'},
 {id:'noodles',vi:'Sợi gạo vàng, rau sống, đậu phộng rang, thêm miếng bánh tráng mè bẻ giòn. Thiếu là tôi biết.',en:'Yellow rice noodles, fresh herbs, roasted peanuts, a snapped sesame cracker. I will know if one is missing.'},
 {id:'fire',vi:'Bếp nguội thì đừng gọi tôi. Bếp, nồi, củi hoặc than, một mồi lửa. Ngày xưa người ta nhóm lửa ở hai chỗ gần sông.',en:'Do not call me over a cold stove. Frame, pot, wood or charcoal, a flame. People once lit fires at two spots by the river.'},
 {id:'bowls',vi:'Múc ra tô cho tử tế. Tôi không ăn trong nồi.',en:'Ladle it into a proper bowl. I do not eat from the pot.'},
 {id:'altar',vi:'Một cái bàn nhỏ, nhang, nến, hoa, một cái dĩa. Năm thứ cho đủ lễ, bày đúng chỗ tôi đợi.',en:'A small table, incense, candles, flowers, a plate. Five things for a proper offering, set where I wait.'},
 {id:'bun',vi:'Trên dĩa phải có cái bánh của người chạy xe. Nghe tiếng rao thì ra đoạn cua mà đón.',en:'The plate needs the bun from the man on the motorbike. When you hear his call, wait at a bend.'},
 {id:'money',vi:'Không ai cho không. Quanh quán nước hay có tiền rơi, khách lỡ đường thì khát nước. Hét giá quá tay là cả đám mang họa.',en:'Nothing is free. Coins fall near the drink stalls, stranded travellers thirst. Ask too much and all of you pay.'},
 {id:'kneel',vi:'Đủ cả rồi thì đứng yên mà khấn, sáu nhịp thở, đừng buông tay.',en:'When all is set, stand still and pray for six breaths. Do not let go.'},
 {id:'ghost',vi:'Nó không đi mãi đâu. Nó thấy ánh đèn từ xa. Tắt đèn, đứng im, nó sẽ lướt qua.',en:'It never walks for long. It sees torchlight from afar. Light off, stand still, and it passes by.'},
]);
export const CLUE_RITES=Object.freeze([
 {id:'incense',prop:'incense',vi:'Giữ E · Thắp nhang',en:'Hold E · Light the incense',done:['Khói vừa bốc lên, có tiếng thì thầm:','As the smoke rises, something whispers:']},
 {id:'candles',prop:'candles',vi:'Giữ E · Châm nến',en:'Hold E · Light the candle',done:['Ngọn nến bùng lên, dưới chân nến có mảnh giấy:','The flame leaps. A scrap of paper lies under it:']},
 {id:'plate',prop:'offering_plate',vi:'Giữ E · Lau dĩa cúng',en:'Hold E · Wipe the offering plate',done:['Dưới lớp bụi có dòng chữ khắc:','Under the dust, words are scratched:']},
]);
export const CLUE_HOLD_SECONDS=2.2;
// Every fragment belongs to exactly one player, so a full team must talk.
export function assignClues({count,rng}){
 const order=shuffled(STORY_FRAGMENTS,rng),rites=shuffled(CLUE_RITES,rng),hands=Array.from({length:count},(_,i)=>({rite:rites[i%rites.length],fragments:[]}));
 order.forEach((f,i)=>hands[i%count].fragments.push(f));
 return hands;
}
