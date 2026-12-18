
(function(){
  var SUN_SVG='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M18.5 18.5L20 20M19 5l-1.5 1.5M5.5 18.5L4 20"/></svg>';
  var MOON_SVG='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/></svg>';
  var root=document.documentElement;
  // Theme: stored preference wins, else prefers-color-scheme on first visit
  try{
    var saved=localStorage.getItem('docutools-theme');
    if(saved==='dark'||saved==='light'){root.setAttribute('data-theme',saved);}
    else if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches){root.setAttribute('data-theme','dark');}
    else{root.setAttribute('data-theme','light');}
  }catch(e){root.setAttribute('data-theme','light');}
  function setTheme(t){root.setAttribute('data-theme',t);try{localStorage.setItem('docutools-theme',t);}catch(e){} var b=document.querySelector('.theme-toggle'); if(b){b.setAttribute('aria-label',t==='dark'?'Switch to light mode':'Switch to dark mode'); b.querySelector('.knob').innerHTML=t==='dark'?MOON_SVG:SUN_SVG;}}
  document.addEventListener('DOMContentLoaded',function(){
    setTheme(root.getAttribute('data-theme')||'light');
    var y=document.getElementById('year'); if(y){y.textContent=new Date().getFullYear();}
    var toggle=document.querySelector('.theme-toggle');
    if(toggle){toggle.addEventListener('click',function(){setTheme(root.getAttribute('data-theme')==='dark'?'light':'dark');});}
    // Hamburger
    var ham=document.querySelector('.hamburger'), mm=document.getElementById('mobile-menu');
    if(ham&&mm){ham.addEventListener('click',function(){var open=mm.classList.toggle('open');ham.setAttribute('aria-expanded',open?'true':'false');});}
    // Dropdowns: click + keyboard, Esc closes, click-outside closes
    document.querySelectorAll('[data-dropdown]').forEach(function(btn){
      var menu=document.getElementById(btn.getAttribute('aria-controls'));
      if(!menu)return;
      function close(){menu.classList.remove('open');btn.setAttribute('aria-expanded','false');}
      function open(){document.querySelectorAll('.dropdown.open').forEach(function(d){d.classList.remove('open');});menu.classList.add('open');btn.setAttribute('aria-expanded','true');}
      btn.addEventListener('click',function(e){e.stopPropagation();menu.classList.contains('open')?close():open();});
      btn.addEventListener('keydown',function(e){if(e.key==='ArrowDown'){e.preventDefault();open();var f=menu.querySelector('a');if(f)f.focus();}});
      menu.addEventListener('keydown',function(e){if(e.key==='Escape'){close();btn.focus();}});
    });
    document.addEventListener('click',function(e){if(!e.target.closest('.dropdown')&&!e.target.closest('[data-dropdown]')){document.querySelectorAll('.dropdown.open').forEach(function(d){d.classList.remove('open');});document.querySelectorAll('[data-dropdown]').forEach(function(b){b.setAttribute('aria-expanded','false');});}});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'){document.querySelectorAll('.dropdown.open').forEach(function(d){d.classList.remove('open');});}});
    // Contact form: validate, show success, never fake sending
    var cf=document.getElementById('contact-form');
    if(cf){cf.addEventListener('submit',function(e){e.preventDefault();var ok=true;
      cf.querySelectorAll('.field-error').forEach(function(n){n.remove();});
      [['contact-name','Please enter your name.'],['contact-email','Please enter a valid email address.'],['contact-message','Please write a message (at least 10 characters).']].forEach(function(pair){
        var el=document.getElementById(pair[0]); if(!el)return; var v=(el.value||'').trim(); var bad=!v||(pair[0]==='contact-email'&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v))||(pair[0]==='contact-message'&&v.length<10);
        if(bad){ok=false;el.setAttribute('aria-invalid','true');var s=document.createElement('p');s.className='field-error';s.textContent=pair[1];el.after(s);} else {el.removeAttribute('aria-invalid');}});
      if(!ok)return;
      var msg=document.getElementById('contact-success'); if(msg){msg.hidden=false;msg.focus&&msg.focus();} cf.reset();
    });}
    // Record recent tool use (called by tool pages via data-tool-slug on body or link clicks)
    document.querySelectorAll('a[data-tool]').forEach(function(a){a.addEventListener('click',function(){DocuTools.recordRecent(a.getAttribute('data-tool'));});});
  });
  window.DocuTools={
    recordRecent:function(slug){try{var r=JSON.parse(localStorage.getItem('docutools-recent')||'[]');r=r.filter(function(x){return x!==slug;});r.unshift(slug);localStorage.setItem('docutools-recent',JSON.stringify(r.slice(0,6)));}catch(e){}},
    getRecent:function(){try{return JSON.parse(localStorage.getItem('docutools-recent')||'[]');}catch(e){return[];}},
    toolBySlug:function(slug){return (window.TOOLS||[]).find(function(t){return t.slug===slug;});},
    icon:function(name){return (window.TOOL_ICONS||{})[name]||'';}
  };
})();

/* Google Analytics 4 (free) — set MEASUREMENT_ID to the site's G-XXXXXXXXXX
   stream ID from analytics.google.com to activate. Empty = no tracking. */
(function () {
  var MEASUREMENT_ID = ""; /* TODO(owner): paste G- ID here */
  if (!MEASUREMENT_ID) return;
  var s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + MEASUREMENT_ID;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag("js", new Date());
  gtag("config", MEASUREMENT_ID, { anonymize_ip: true });
})();
