extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var hz = int(OS.get_cmdline_user_args()[0])
	Engine.physics_ticks_per_second = hz
	var sim = load("res://dynamics.gd").new()
	root.add_child(sim)
	sim.throttle = 2
	sim.car.position.y += 6
	sim.points[7].x += 16
	var start = Time.get_ticks_usec()
	for i in hz*2+1:
		await physics_frame
	assert(sim.impact_count == 1 and abs(sim.car.position.x-297)<1)
	assert(abs(sim.car.position.y-150)<1 and sim.points[0]==Vector2(40,12))
	for e in sim.edges:
		assert(sim.points[e.x].distance_to(sim.points[e.y])<14)
	print("run ",hz," Hz ",sim.car.position, " simulation_us ",sim.simulation_usec," elapsed_us ",Time.get_ticks_usec()-start)
	sim.free()
	var slow = load("res://dynamics.gd").new()
	root.add_child(slow)
	slow.throttle = .2
	for i in hz*2+1:
		await physics_frame
	assert(slow.impact_count == 0 and abs(slow.car.position.x-111)<1)
	slow.throttle = -1
	for i in ceili(hz*0.25):
		await physics_frame
	assert(slow.car.position.x<108)
	print("PASS low speed threshold and reverse")
	quit()
