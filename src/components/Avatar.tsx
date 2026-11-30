import type{Presence}from'../types/models';
function initials(name:string){return name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()||'V';}
export function Avatar({path,name,size='md',presence,showPresence=false}:{path:string|null|undefined;name:string;size?:'sm'|'md'|'lg';presence?:Presence|'offline';showPresence?:boolean}){
  return <span className={`avatar avatar-${size}`} aria-label={name} title={name}>{path?<img src={path} alt=""/>:<span>{initials(name)}</span>}{showPresence&&<i className={`presence presence-${presence??'offline'}`}/>}</span>;
}
