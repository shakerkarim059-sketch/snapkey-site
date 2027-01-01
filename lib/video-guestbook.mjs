export const MESSAGE_MAX_BYTES=25*1024*1024;
export const MESSAGE_MAX_SECONDS=60;
export const MAX_MESSAGES=100;
const question=(id,text)=>({id,text});
const free=question('open','Was möchtest du uns noch mitgeben?');
export const WEDDING_PROMPTS=[
 question('advice','Welchen Rat gebt ihr uns für unsere Ehe?'),
 question('wish','Was wünscht ihr uns für unsere Zukunft?'),
 question('memory','Was ist eure schönste Erinnerung mit uns?'),
 question('free','Was möchtet ihr uns noch mit auf den Weg geben?')
];
const profile=(label,intro,prompts)=>({label,intro,prompts});
const occasionProfiles={
 wedding:profile('Was möchtet ihr dem Brautpaar sagen?','Ein Rat für die Ehe, ein Wunsch oder eine persönliche Erinnerung für das Brautpaar.',WEDDING_PROMPTS),
 birthday:profile('Was möchtest du dem Geburtstagskind sagen?','Eine persönliche Glückwunschbotschaft, eine lustige Geschichte oder ein Wunsch für das neue Lebensjahr.',[
  question('birthday_wish','Was wünschst du dem Geburtstagskind für das neue Lebensjahr?'),
  question('birthday_memory','Was ist deine schönste oder lustigste Erinnerung mit dem Geburtstagskind?'),
  question('birthday_advice','Was möchtest du dem Geburtstagskind mit auf den Weg geben?'),free]),
 family:profile('Welche Erinnerung möchtest du unserer Familie schenken?','Erzähle eine Geschichte aus unserer Familie oder halte eine Botschaft für die nächste Generation fest.',[
  question('family_memory','Welche gemeinsame Familienerinnerung bedeutet dir besonders viel?'),
  question('family_tradition','Welche Familientradition würdest du gerne weitergeben?'),
  question('family_message','Was möchtest du unserer Familie für die Zukunft mitgeben?'),free]),
 child:profile('Was möchtest du dem Kind für seinen Lebensweg mitgeben?','Eine liebevolle Botschaft an das Kind, die es sich später selbst ansehen kann.',[
  question('child_wish','Was wünschst du dem Kind für sein Leben?'),
  question('child_advice','Welchen Rat möchtest du dem Kind für seinen Lebensweg mitgeben?'),
  question('child_memory','Welche schöne Erinnerung an diesen Tag möchtest du dem Kind erzählen?'),free]),
 holiday:profile('Was möchtest du von dieser Reise festhalten?','Bewahre eure schönsten Reiseerlebnisse in einer persönlichen Videobotschaft.',[
  question('holiday_memory','Was war dein schönster Moment auf dieser Reise?'),
  question('holiday_fun','Welche lustige Geschichte darf nicht vergessen werden?'),
  question('holiday_tip','Was würdest du beim nächsten gemeinsamen Urlaub wieder machen?'),free]),
 anniversary:profile('Was möchtest du zum Jubiläum sagen?','Würdige gemeinsame Jahre und halte Erinnerungen und Wünsche für die Zukunft fest.',[
  question('anniversary_memory','An welche gemeinsame Zeit erinnerst du dich besonders gerne?'),
  question('anniversary_wish','Was wünschst du für die kommenden Jahre?'),
  question('anniversary_advice','Was macht dieses Jubiläum für dich besonders?'),free]),
 company:profile('Welche Botschaft möchtest du dem Team hinterlassen?','Teile ein Highlight, ein Dankeschön oder einen Wunsch für die gemeinsame Zukunft.',[
  question('company_memory','Was war dein persönliches Highlight dieses Events?'),
  question('company_thanks','Wofür möchtest du dem Team Danke sagen?'),
  question('company_future','Was wünschst du dem Team für die Zukunft?'),free]),
 review:profile('Was soll von diesem Rückblick bleiben?','Halte einen besonderen Moment, eine Erfahrung oder einen Wunsch für die Zukunft fest.',[
  question('review_memory','Welcher Moment ist dir besonders in Erinnerung geblieben?'),
  question('review_lesson','Was hast du aus dieser Zeit mitgenommen?'),
  question('review_future','Worauf freust du dich als Nächstes?'),free]),
 other:profile('Was möchtest du den Gastgebern sagen?','Erzähle eine persönliche Erinnerung oder hinterlasse eine Botschaft für die Gastgeber.',[
  question('event_memory','Was war dein schönster Moment bei diesem Event?'),
  question('event_wish','Was möchtest du den Gastgebern wünschen?'),free]),
};
const aliases={
 'hochzeit':'wedding','geburtstag':'birthday','familienalbum':'family','familienfeier':'family','familientreffen':'family',
 'taufe':'child','baby / taufe':'child','baby/taufe':'child','baby':'child','urlaub':'holiday',
 'jubiläum':'anniversary','firmenevent':'company','firmenfeier':'company','rückblick':'review','sonstiges':'other'
};
export function guestbookFor(category){const key=String(category||'').trim().toLowerCase();return occasionProfiles[Object.hasOwn(aliases,key)?aliases[key]:'other'];}
const promptLabels=new Map(Object.values(occasionProfiles).flatMap(p=>p.prompts.map(q=>[q.id,q.text])));
export function promptLabel(id){return promptLabels.get(id)||'Persönliche Videobotschaft';}
export const ALL_VIDEO_PROMPT_IDS=Object.freeze([...promptLabels.keys()]);
const formats={"video/mp4":"mp4","video/quicktime":"mov","video/webm":"webm"};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function validVideo({size,type,duration,prompt}={},category='Hochzeit'){return Number.isInteger(size)&&size>0&&size<=MESSAGE_MAX_BYTES&&Object.hasOwn(formats,type)&&Number.isFinite(duration)&&duration>0&&duration<=MESSAGE_MAX_SECONDS&&guestbookFor(category).prompts.some(p=>p.id===prompt);}
export function videoPath(eventId,id,type){if(!uuid.test(String(eventId))||!uuid.test(String(id))||!Object.hasOwn(formats,type))throw Error('Invalid video context');return `events/${eventId}/${id}.${formats[type]}`;}
export function validVideoPath(row,eventId){try{return String(row.event_id)===String(eventId)&&row.file_path===videoPath(eventId,row.id,row.mime_type);}catch{return false;}}
export function mayListVideo(role,retention){return role==='admin'&&['legacy','active','permanent','export-only'].includes(retention.state);}
export function maySubmitVideo(role,retention){return ['guest','admin'].includes(role)&&['legacy','active','permanent'].includes(retention.state);}
