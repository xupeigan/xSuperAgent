// Local convenience only. A parse can highlight a field but can never commit an action.
function number(token){
 if(/^\d{1,2}$/.test(token))return Number(token)
 const digit=c=>'零一二三四五六七八九'.indexOf(c)
 if(token==='两')return 2
 if(/^[一二三四五六七八九]$/.test(token))return digit(token)
 const m=token.match(/^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/)
 return m?(m[1]?digit(m[1]):1)*10+(m[2]?digit(m[2]):0):0
}
export function localHint(goal){
 const lines=String(goal||'').split(/\n|\s*补充或纠正\s*/).map(v=>v.trim()).filter(Boolean)
 let row=0,text=''
 if(lines.length>5)return {row,text}
 for(const line of lines){
  const part=line.match(/^(?:(?:请|帮我|请帮我)\s*)?(?:(?:改到|改成在?|改为在?|换到|填在|在|到|把内容改到)\s*)?(?:第\s*)?([0-9一二三四五六七八九十两]{1,3})\s*(?:行|个输入框)(?:的?输入框)?(?:里|中|内)?[，,、。\s]*(.*)$/u)
  if(!part)return {row:0,text:''}
  row=number(part[1])
  const tail=part[2].replace(/[。！!]+$/,'').trim()
  if(tail){
   const command=tail.match(/^(?:输入|填入|填写|写入|写上)[：:\s]*(.+)$/u)
   if(!command)return {row:0,text:''}
   text=command[1].replace(/^“(.+)”$/u,'$1').replace(/^「(.+)」$/u,'$1').replace(/^"(.+)"$/,'$1')
  }
 }
 if(row<=0||row>99||!text||text.length>400)return {row:0,text:''}
 return {row,text}
}
