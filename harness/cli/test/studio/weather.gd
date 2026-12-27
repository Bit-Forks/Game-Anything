extends SceneTree
func _initialize():
	call_deferred("run")
func run():
	var w = load("res://weather.gd").new()
	var cam = Camera3D.new()
	cam.position.z = 2
	var light = DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-25,20,0)
	var target = MeshInstance3D.new()
	target.mesh = SphereMesh.new()
	for n in [cam,light,target,w]:
		root.add_child(n)
	w.attach(target,light)
	var baseline
	var totals = [[],[],[]]
	for level in [0,2,1,1,2,0]:
		w.set_quality(level)
		for i in 25:
			await RenderingServer.frame_post_draw
		var frame = root.get_texture().get_image()
		var center = frame.get_pixel(320,180)
		assert(center!=frame.get_pixel(10,10))
		if level==0:
			assert(not w.post.visible and target.material_override==null and light.light_energy==1)
			baseline = center
		else:
			assert(center!=baseline and w.post.size.x==640)
			assert(w.post.material == (w.overlay if level==1 else w.full))
		frame.save_png("res://level%d.png"%level)
		var start = Time.get_ticks_usec()
		for i in 120:
			await RenderingServer.frame_post_draw
		root.get_texture().get_image()
		totals[level].append((Time.get_ticks_usec()-start)/120.0)
		print(level," ",center," ",frame.get_size())
	print("PASS wall us/frame including terminal readback, original eco full ",totals)
	quit()
