async function runSearch(raw){
  const query=String(raw||'').trim();
  if(!query){
    showToast('Enter a product name or use voice search.');
    $('queryInput').focus();
    return;
  }

  $('queryInput').value=query;
  searches.push({query,at:Date.now()});
  if(searches.length>300)searches=searches.slice(-300);
  save();
  renderDashboard();

  const root=$('searchResults');
  root.innerHTML='<div class="rag-loading"><span class="loading-spinner"></span><div><b>Searching store inventory…</b><p>Matching your request against the latest inventory records.</p></div></div>';

  $('searchButton').disabled=true;

  try{
    const response=await fetch('/api/ask',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({query,language:language(),products})
    });

    const data=await response.json().catch(()=>({}));

    if(!response.ok){
      throw new Error(data.error||`Request failed (${response.status})`);
    }

    renderRagResult(query,data);

  }catch(error){
    const local=searchProducts(query);
    renderResults(query,local);

  }finally{
    $('searchButton').disabled=false;
  }
}
