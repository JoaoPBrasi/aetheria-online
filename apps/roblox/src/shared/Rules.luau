local Rules = {}

Rules.step = 0.05
Rules.speed = 160
Rules.reach = 72
Rules.treeCooldown = 20
Rules.hair = { "Curto", "Comprido", "Coque", "Sem cabelo" }
Rules.palettes = {
	clothes = { "#c4d597", "#578ba7", "#b76a52", "#7d699a", "#d4ad63", "#384f59" },
	skin = { "#f3d2b0", "#e1b68c", "#c18a60", "#9c654a", "#754834", "#4d3026" },
	hair = { "#59422f", "#221e21", "#bf9253", "#cfbda7", "#a34c35", "#5e6f8a" },
}

local function integer(value, minimum, maximum)
	return type(value) == "number" and value >= minimum and value <= maximum and value % 1 == 0
end

function Rules.look(clothes, skin, hair, style)
	if not integer(clothes, 1, #Rules.palettes.clothes)
		or not integer(skin, 1, #Rules.palettes.skin)
		or not integer(hair, 1, #Rules.palettes.hair)
		or not integer(style, 1, #Rules.hair) then
		return nil
	end
	return { clothes = clothes, skin = skin, hair = hair, style = style }
end

function Rules.newPlayer(map)
	return {
		x = map.spawn.x, y = map.spawn.y, facing = "down",
		look = Rules.look(1, 2, 1, 1), queue = {}, received = 0, ack = 0,
		wood = 0, xp = 0, hasAxe = true, lastWalk = -math.huge,
	}
end

function Rules.canStand(map, x, y)
	if not (x >= 9 and x < map.width - 9 and y >= 6 and y < map.height - 6) then
		return false
	end
	if math.abs(x - map.tree.x) < 20 and math.abs(y - map.tree.y) < 15 then
		return false
	end
	for _, px in { x - 9, x + 9 } do
		for _, py in { y - 6, y + 6 } do
			local row = map.blocked[math.floor(py / map.tile) + 1]
			if string.byte(row, math.floor(px / map.tile) + 1) ~= 48 then
				return false
			end
		end
	end
	return true
end

function Rules.move(map, x, y, dx, dy)
	local length = math.sqrt(dx * dx + dy * dy)
	if length == 0 then
		return x, y
	end
	local distance = Rules.speed * Rules.step
	local steps = math.ceil(distance / 4)
	local stepX, stepY = dx / length * distance / steps, dy / length * distance / steps
	for _ = 1, steps do
		if Rules.canStand(map, x + stepX, y) then x += stepX end
		if Rules.canStand(map, x, y + stepY) then y += stepY end
	end
	return x, y
end

function Rules.facing(dx, dy, current)
	if dy < 0 then return "up" end
	if dy > 0 then return "down" end
	if dx < 0 then return "left" end
	if dx > 0 then return "right" end
	return current
end

function Rules.enqueue(state, sequence, dx, dy)
	if not integer(sequence, state.received + 1, 2147483647)
		or not integer(dx, -1, 1) or not integer(dy, -1, 1) or #state.queue >= 4 then
		return false
	end
	state.received = sequence
	table.insert(state.queue, { seq = sequence, dx = dx, dy = dy })
	return true
end

function Rules.advance(state, map, now)
	local input = table.remove(state.queue, 1)
	if not input then return end
	local x, y = Rules.move(map, state.x, state.y, input.dx, input.dy)
	if x ~= state.x or y ~= state.y then state.lastWalk = now end
	state.x, state.y, state.ack = x, y, input.seq
	state.facing = Rules.facing(input.dx, input.dy, state.facing)
end

function Rules.inReach(map, x, y)
	return (map.tree.x - x) ^ 2 + (map.tree.y - y) ^ 2 <= Rules.reach ^ 2
end

function Rules.gather(state, map, tree, now)
	if not Rules.inReach(map, state.x, state.y) then return false, "Aproxime-se da árvore." end
	if not state.hasAxe then return false, "É preciso ter um machado na mochila." end
	if tree.readyAt > now then return false, "A árvore ainda está crescendo." end
	-- A reserva e a recompensa são síncronas no servidor.
	tree.readyAt = now + Rules.treeCooldown
	state.wood += 3
	state.xp += 10
	return true, "+3 madeira  ·  +10 XP de Lenhador"
end

return Rules
