extends Node2D

var buses := {}
var events := {}
var channels := {}
var clips := {}

func _ready():
	var config = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir()+"/soundscape.json"))
	for group in config.groups:
		var i = AudioServer.bus_count
		AudioServer.add_bus()
		AudioServer.set_bus_name(i,"GA_%s_%s" % [get_instance_id(),group.name])
		buses[group.name] = AudioServer.get_bus_name(i)
		mix(group.name,group.db)
	for event in config.events:
		events[event.name] = event

func mix(group, db):
	if not buses.has(group) or not is_finite(db):
		return false
	var i = AudioServer.get_bus_index(buses[group])
	if i < 1:
		return false
	AudioServer.set_bus_volume_db(i,clampf(db,-80,0))
	return true

func trigger(channel, event, at = Vector2.ZERO, pitch = 1.0):
	if not events.has(event) or not is_finite(pitch) or pitch <= 0:
		return null
	var e = events[event]
	if not clips.get(e.clip) is AudioStream or AudioServer.get_bus_index(buses[e.group]) < 1:
		return null
	stop(channel)
	var p
	if e.ambient:
		p = AudioStreamPlayer.new()
	else:
		p = AudioStreamPlayer2D.new()
		p.max_distance = e.radius
		p.position = at
	p.bus = buses[e.group]
	p.volume_db = e.db
	p.pitch_scale = clampf(pitch,.25,4)
	p.stream = clips[e.clip]
	add_child(p)
	channels[channel] = p
	p.finished.connect(func():
		if channels.get(channel) == p:
			stop(channel))
	p.play()
	return p

func stop(channel):
	var p = channels.get(channel)
	channels.erase(channel)
	if is_instance_valid(p):
		p.stop()
		p.queue_free()

func _exit_tree():
	for key in channels.keys():
		stop(key)
	for bus in buses.values():
		var i = AudioServer.get_bus_index(bus)
		if i > 0:
			AudioServer.remove_bus(i)
	buses.clear()
