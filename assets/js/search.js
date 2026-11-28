
(function(){
  // Site root derived from this script's own URL, so generated links work both
  // at a domain root (Cloudflare Pages) and under a subpath (GitHub Pages /docutools/).
  var SITE_ROOT=(function(){var s=(document.currentScript&&document.currentScript.src)||'';var i=s.indexOf('/assets/js/');return i>=0?s.slice(0,i):'';})();
  function toolUrl(slug){return SITE_ROOT+'/tools/'+slug+'/';}
  function renderList(box, query){
    var tools=(window.TOOLS||[]); var q=(query||'').trim().toLowerCase();
    if(!q){box.classList.remove('open');box.innerHTML='';return;}
    var hits=tools.filter(function(t){return (t.title+' '+t.description+' '+t.category+' '+(t.keywords||[]).join(' ')).toLowerCase().indexOf(q)>-1;}).slice(0,8);
    if(!hits.length){box.innerHTML='<p class="search-empty" role="status">No tools found — try &lsquo;Merge&rsquo; or &lsquo;Compress&rsquo;</p>';box.classList.add('open');return;}
    box.innerHTML=hits.map(function(t){return '<a href="'+toolUrl(t.slug)+'" data-tool="'+t.slug+'"><span class="tool-icon '+t.pastel+'" aria-hidden="true">'+(window.TOOL_ICONS[t.icon]||'')+'</span><span>'+t.title+'<small>'+t.description+'</small></span></a>';}).join('');
    box.classList.add('open');
  }
  document.addEventListener('DOMContentLoaded',function(){
    document.querySelectorAll('[data-live-search]').forEach(function(input){
      var box=document.getElementById(input.getAttribute('aria-controls'))||input.closest('.search-bar').querySelector('.search-results');
      if(!box)return;
      input.addEventListener('input',function(){renderList(box,input.value);});
      input.addEventListener('focus',function(){if(input.value)renderList(box,input.value);});
      input.addEventListener('keydown',function(e){if(e.key==='Enter'){var first=box.querySelector('a');if(first){e.preventDefault();window.location.href=first.getAttribute('href');}else if(input.form){/* let form go to tools directory */}} if(e.key==='Escape'){box.classList.remove('open');}});
      document.addEventListener('click',function(e){if(!e.target.closest('.search-bar'))box.classList.remove('open');});
      var form=input.closest('form'); if(form){form.addEventListener('submit',function(e){e.preventDefault();var first=box.querySelector('a');if(first){window.location.href=first.getAttribute('href');}else{window.location.href=SITE_ROOT+'/tools/?q='+encodeURIComponent(input.value);}});}
    });
    // Tools directory page rendering
    var grid=document.getElementById('all-tools-grid');
    if(grid&&window.TOOLS){
      var state={q:'',cat:'All',sort:'popular'};
      var popular=window.DOCUTOOLS_POPULAR||[];
      function card(t){return '<a class="tool-card" href="'+toolUrl(t.slug)+'" data-tool="'+t.slug+'"><span class="tool-icon '+t.pastel+'" aria-hidden="true">'+(window.TOOL_ICONS[t.icon]||'')+'</span><span><h3>'+t.title+'</h3><p>'+t.description+'</p></span><span class="tool-arrow" aria-hidden="true">→</span></a>';}
      function render(){
        var list=window.TOOLS.filter(function(t){var okCat=state.cat==='All'||t.category===state.cat;var q=state.q.toLowerCase();var okQ=!q||(t.title+' '+t.description+' '+t.category+' '+(t.keywords||[]).join(' ')).toLowerCase().indexOf(q)>-1;return okCat&&okQ;});
        if(state.sort==='az'){list=list.slice().sort(function(a,b){return a.title.localeCompare(b.title);});}
        else{list=list.slice().sort(function(a,b){return (popular.indexOf(a.slug)===-1?99:popular.indexOf(a.slug))-(popular.indexOf(b.slug)===-1?99:popular.indexOf(b.slug));});}
        grid.innerHTML=list.length?list.map(card).join(''):'<p class="search-empty">No tools found — try a different search or category.</p>';
        var c=document.getElementById('tool-count'); if(c)c.textContent=list.length+' tool'+(list.length===1?'':'s');
      }
      var si=document.getElementById('tools-search'); if(si)si.addEventListener('input',function(){state.q=si.value;render();});
      document.querySelectorAll('[data-filter-cat]').forEach(function(b){b.addEventListener('click',function(){state.cat=b.getAttribute('data-filter-cat');document.querySelectorAll('[data-filter-cat]').forEach(function(x){x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',x===b?'true':'false');});render();});});
      document.querySelectorAll('[data-sort]').forEach(function(b){b.addEventListener('click',function(){state.sort=b.getAttribute('data-sort');document.querySelectorAll('[data-sort]').forEach(function(x){x.classList.toggle('active',x===b);});render();});});
      var params=new URLSearchParams(window.location.search); if(params.get('q')&&si){si.value=params.get('q');state.q=params.get('q');}
      if(params.get('cat')){var b=document.querySelector('[data-filter-cat="'+params.get('cat')+'"]');if(b)b.click();}
      render();
      // Recently used
      var rl=document.getElementById('recent-list'), rw=document.getElementById('recent-wrap');
      if(rl&&window.DocuTools){var rec=window.DocuTools.getRecent().map(function(s){return window.DocuTools.toolBySlug(s);}).filter(Boolean);
        if(rec.length){rw.hidden=false;rl.innerHTML=rec.map(function(t){return '<li><a href="'+toolUrl(t.slug)+'">'+t.title+'</a></li>';}).join('');}}
    }
  });
})();
