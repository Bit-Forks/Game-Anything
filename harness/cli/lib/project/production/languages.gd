extends RefCounted

var catalog
func _init():
	catalog = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir()+"/languages.json"))

func subtitle(locale, time, values):
	if not catalog.tables.has(locale):
		return {}
	for cue in catalog.cues:
		if time>=cue.start and time<cue.end:
			var line = catalog.tables[locale][cue.key]
			return {"text":line.text.format(values),"voice":line.voice,"offset":time-cue.start}
	return {}

func audit(font: Font, pixels: int, values: Dictionary, clips: Dictionary):
	var errors = []
	for locale in catalog.tables:
		for cue in catalog.cues:
			var line = catalog.tables[locale][cue.key]
			var text = line.text.format(values)
			var key = locale+"/"+cue.key
			if "{" in text:
				errors.append(key+" placeholder")
			for i in text.length():
				if text[i]!="\n" and not font.has_char(text.unicode_at(i)):
					errors.append(key+" glyph "+text[i])
			var size = font.get_multiline_string_size(text,HORIZONTAL_ALIGNMENT_LEFT,-1,pixels)
			if size.x>cue.width or size.y>cue.height:
				errors.append(key+" overflow")
			var stream = clips.get(line.voice)
			if not stream is AudioStream or stream.get_length()<=0:
				errors.append(key+" missing voice")
			elif stream.get_length()>cue.end-cue.start:
				errors.append(key+" voice overrun")
	return errors
