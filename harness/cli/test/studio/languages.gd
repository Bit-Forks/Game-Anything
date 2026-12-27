extends SceneTree

func _initialize():
	var l = load("res://languages.gd").new()
	var font = FontFile.new()
	assert(font.load_dynamic_font("/System/Library/Fonts/STHeiti Medium.ttc")==OK)
	var values = {"name":"Sol"}
	var clips = {}
	var stream = AudioStreamWAV.new()
	var data = PackedByteArray()
	data.resize(11025)
	stream.data = data
	stream.mix_rate = 22050
	for table in l.catalog.tables.values():
		for line in table.values():
			clips[line.voice] = stream
	var result = l.audit(font,20,values,clips)
	print("font audit ",result)
	assert(result.is_empty())
	assert(l.subtitle("zh_CN",1.5,values).text=="点亮了。")
	assert(l.subtitle("es",2.5,values).is_empty())
	assert(l.subtitle("en",.1,values).text=="Sol, light it.")
	clips.erase("light_zh")
	l.catalog.tables.en.lit.text = String.chr(0x10fffd)
	l.catalog.tables.es.lit.text = "Sol".repeat(30)
	result = l.audit(font,20,{},clips)
	print(result)
	assert("zh_CN/lamp missing voice" in result and "es/lit overflow" in result and "en/lamp placeholder" in result)
	assert(result.any(func(e):return e.begins_with("en/lit glyph")))
	print("PASS three locales")
	quit()
