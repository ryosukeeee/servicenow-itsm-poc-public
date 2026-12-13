(function execute(inputs, outputs) {
    var reason='connection';
    var base=gs.getProperty('x_demo_itops.health_url','https://health.invalid');
    if(!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(base)) base='https://health.invalid';
    var scenario=String(inputs.event_id).split('-')[0];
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
                reason=status;
            }
        }else if(res.getStatusCode()>0) reason='HTTP '+res.getStatusCode();
    } catch(ignore) {}
    outputs.result = reason;
})(inputs, outputs);
