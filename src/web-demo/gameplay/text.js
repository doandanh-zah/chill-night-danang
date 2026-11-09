import { NIGHT1_STRINGS, VONGS } from '../vietnam/content.js';
import { getLang } from '../../i18n.js';
export const SOULS = Object.fromEntries(VONGS.map(v=>[v.id,v]));
export function nt(key,params={}) { let text=NIGHT1_STRINGS[getLang()]?.[key]??NIGHT1_STRINGS.vi[key]??key; for(const [k,v] of Object.entries(params))text=text.replaceAll('{'+k+'}',String(v)); return text; }
export function objective(q,holder='') {
 if(q.stage==='prologue'&&q.showAt>=0)return nt('obj_show');
 if(q.stage==='seek')return nt('obj_seek',{c:q.found.length});
 if(q.stage==='lantern'&&q.items.lantern.ground)return nt('obj_lanternLost');
 if(q.stage==='lantern'&&q.holderOf('lantern')!==null)return nt('obj_lanternHeld',{n:holder});
 if(q.stage==='call')return nt('obj_call',{n:holder});
 return nt('obj_'+q.stage);
}
export function clue(q,id) { return nt(`clue_${q.vongId}_${['name','memory','food'][q.clues[id].kind]}`); }
export function journal(id){const extras={vi:{bike:'Xe đạp là lựa chọn để đi nhanh hơn, không phải bước bắt buộc. Có thể trả xe ở trạm còn chỗ.',money:'Ví tiền của cả nhóm dùng chung để mua nước hoặc thuê xe.'},en:{bike:'Bicycles are optional. Return one to a rack with a free slot.',money:'The shared wallet pays for water and bicycle rental.'}};return extras[getLang()]?.[id]??nt('j_'+id);}
