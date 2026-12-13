(function(request,response){
    if (!gs.hasRole('x_demo_itops.ingest')) return response.setStatus(403);
    var d = request.body.data;
    if (!d || ['test','test2'].indexOf(d.source)<0 || typeof d.event_id !== 'string' ||
        !/^[a-z0-9-]{1,64}$/.test(d.event_id) || typeof d.summary !== 'string' ||
        !d.summary.trim() || d.summary.length>160) return response.setStatus(400);
    function find(){
        var existing = new GlideRecord('x_demo_itops_alarm');
        existing.addQuery('source',d.source);
        existing.addQuery('event_id',d.event_id);
        existing.query();
        return existing.next() ? existing.getUniqueValue() : null;
    }
    var id=find(), created=false;
    if (!id) {
        var alarm=new GlideRecord('x_demo_itops_alarm');
        alarm.initialize();
        alarm.source=d.source;
        alarm.event_id=d.event_id;
        alarm.summary=d.summary;
        alarm.phase='queued';
        try { id=alarm.insert(); } catch(ignore) { id=null; }
        created=!!id;
        if (!id) id=find();
    }
    if (!id) return response.setStatus(500);
    response.setStatus(created?202:200);
    response.setBody({id:String(id),created:created});
})(request,response);
