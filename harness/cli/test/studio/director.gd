extends SceneTree
var pose
var mouth
func _initialize():
	call_deferred("run")

func run():
	var d = load("res://director.gd").new()
	var cam = Camera2D.new()
	var actor = Node2D.new()
	var label = Label.new()
	var input = Node.new()
	for n in [d,cam,actor,label,input]:
		root.add_child(n)
	d.performance.connect(func(_a,p,m): pose=p; mouth=m)
	assert(not d.play(cam,{},label,input))
	for skip in [true,false]:
		assert(d.play(cam,{"Finch":actor},label,input))
		assert(not input.can_process())
		d._process(.75)
		assert(cam.position.x == 40 and actor.position.x == 65 and mouth == 2 and pose=="reach")
		d.interrupt()
		d._process(2)
		assert(label.text=="Light the beacon." and d.elapsed==.75)
		d.interrupt(false)
		d._process(.75)
		assert(cam.position.x==130 and label.text=="点亮了。" and pose=="rest")
		if skip:
			d.stop()
		else:
			d._process(1)
		assert(input.can_process() and label.text=="" and cam.position.x==0 and mouth==0 and not d.active)
	print("PASS synchronized shots, pause, resume, skip, replay, release")
	quit()
