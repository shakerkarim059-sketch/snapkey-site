export const MESSAGE_MAX_BYTES=25*1024*1024;
export const MESSAGE_MAX_SECONDS=60;
export const MAX_MESSAGES=100;
export const WEDDING_PROMPTS=[
 {id:'advice',text:'Welchen Rat gebt ihr uns für unsere Ehe?'},
 {id:'wish',text:'Was wünscht ihr uns für unsere Zukunft?'},
 {id:'memory',text:'Was ist eure schönste Erinnerung mit uns?'},
 {id:'free',text:'Was möchtet ihr uns noch mit auf den Weg geben?'}
];
const formats={"video/mp4":"mp4","video/quicktime":"mov","video/webm":"webm"};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function validVideo({size,type,duration,prompt}={}){return Number.isInteger(size)&&size>0&&size<=MESSAGE_MAX_BYTES&&Object.hasOwn(formats,type)&&Number.isFinite(duration)&&duration>0&&duration<=MESSAGE_MAX_SECONDS&&WEDDING_PROMPTS.some(p=>p.id===prompt);}
export function videoPath(eventId,id,type){if(!uuid.test(String(eventId))||!uuid.test(String(id))||!Object.hasOwn(formats,type))throw Error('Invalid video context');return `events/${eventId}/${id}.${formats[type]}`;}
export function validVideoPath(row,eventId){try{return String(row.event_id)===String(eventId)&&row.file_path===videoPath(eventId,row.id,row.mime_type);}catch{return false;}}
export function mayListVideo(role,retention){return role==='admin'&&['legacy','active','permanent','export-only'].includes(retention.state);}
export function maySubmitVideo(role,retention){return ['guest','admin'].includes(role)&&['legacy','active','permanent'].includes(retention.state);}
