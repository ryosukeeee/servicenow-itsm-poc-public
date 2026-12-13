(function(current){
    current.phase='failed';
    if(gs.getProperty('glide.email.smtp.active','true')!='false') return;
    var user=new GlideRecord('sys_user');
    if(!user.get('user_name','itops.poc.test') || user.getValue('email')!='itops@example.invalid') return;
    current.recipient=user.getUniqueValue();
    var inc=new GlideRecord('incident');
    inc.initialize();
    inc.short_description='[ITOPS TEST] '+current.getUniqueValue();
    inc.description=current.getValue('summary');
    inc.caller_id=user.getUniqueValue();
    var id=inc.insert();
    if(!id) return;
    current.incident=id;
    var verdict='判定不能', reason='connection';
    var base=gs.getProperty('x_demo_itops.health_url','https://health.invalid');
    if(!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(base)) base='https://health.invalid';
    var scenario=current.getValue('event_id').split('-')[0];
    if(['ok','down','unknown','bad','error','slow'].indexOf(scenario)<0) scenario='unknown';
    try {
        var msg=new sn_ws.RESTMessageV2();
        msg.setHttpMethod('get');
        msg.setEndpoint(base+'/health/'+scenario);
        msg.setHttpTimeout(5000);
        var res=msg.execute();
        if(res.getStatusCode()==200){
            reason='invalid response';
            var status=JSON.parse(res.getBody()).status;
            if(status==='ok'||status==='down'){
                verdict=status==='ok'?'正常':'異常';
                reason=status;
            }
        }else if(res.getStatusCode()>0) reason='HTTP '+res.getStatusCode();
    } catch(ignore) {}
    current.verdict=verdict;
    current.reason=reason;
    inc.work_notes='[ITOPS] '+verdict+' ('+reason+')';
    if(inc.update()) current.phase='done';
})(current);
