local AssetService = game:GetService("AssetService")
local EncodingService = game:GetService("EncodingService")

local View = {}
View.__index = View

local hairLayers = { "short", "long", "bun" }
local avatarLayers = { "backHair", "base", "skin", "clothes", "hair" }

function View.new(world, map, art, pixels, rules)
	local self = setmetatable({ world = world, map = map, art = art, rules = rules, images = {} }, View)
	for key, texture in art.textures do
		local folder = pixels:FindFirstChild(key)
		local parts = table.create(texture.parts)
		for i = 1, texture.parts do parts[i] = require(folder:FindFirstChild(tostring(i))) end
		local compressed = EncodingService:Base64Decode(buffer.fromstring(table.concat(parts)))
		local rgba = EncodingService:DecompressBuffer(compressed, Enum.CompressionAlgorithm.Zstd)
		assert(buffer.len(rgba) == texture.width * texture.height * 4, "Tamanho de textura inválido: " .. key)
		local dimensions = Vector2.new(texture.width, texture.height)
		local image = AssetService:CreateEditableImage({ Size = dimensions })
		assert(image, "Sem memória para a textura: " .. key)
		image:WritePixelsBuffer(Vector2.zero, dimensions, rgba)
		self.images[key] = { object = image, content = Content.fromObject(image) }
	end
	local ground = self:image(world)
	self:frame(ground, { texture = "Ground", u = 0, v = 0, w = map.width, h = map.height })
	for _, object in art.scenery do
		local image = self:image(world)
		self:frame(image, object)
		image.Position = UDim2.fromOffset(object.x, object.y)
		image.ZIndex = self:depth(object.depth)
	end
	self.tree = self:image(world)
	self:frame(self.tree, art.tree)
	self.tree.Position = UDim2.fromOffset(map.tree.x - art.tree.w / 2, map.tree.y - art.tree.h)
	self.tree.ZIndex = self:depth(map.tree.y)
	self.stump = Instance.new("Frame")
	self.stump.Size = UDim2.fromOffset(20, 9)
	self.stump.Position = UDim2.fromOffset(map.tree.x - 10, map.tree.y - 9)
	self.stump.BackgroundColor3 = Color3.fromRGB(117, 78, 45)
	self.stump.BorderSizePixel = 2
	self.stump.BorderColor3 = Color3.fromRGB(63, 44, 33)
	self.stump.ZIndex = self.tree.ZIndex
	self.stump.Parent = world
	self.fire = self:image(world)
	self.fire.Size = UDim2.fromOffset(32, 32)
	self.fire.Position = UDim2.fromOffset(map.spawn.x - 65, map.spawn.y - 24)
	self.fire.ZIndex = self:depth(map.spawn.y + 8)
	return self
end

function View:image(parent)
	local image = Instance.new("ImageLabel")
	image.BackgroundTransparency = 1
	image.BorderSizePixel = 0
	image.ResampleMode = Enum.ResamplerMode.Pixelated
	image.Parent = parent
	return image
end

function View:frame(image, frame)
	if image:GetAttribute("Atlas") ~= frame.texture then
		image.ImageContent = self.images[frame.texture].content
		image:SetAttribute("Atlas", frame.texture)
	end
	image.ImageRectOffset = Vector2.new(frame.u, frame.v)
	image.ImageRectSize = Vector2.new(frame.w, frame.h)
	image.Size = UDim2.fromOffset(frame.w, frame.h)
end

function View:depth(y)
	return 2 + math.max(0, math.floor(y))
end

function View:avatar(parent, name)
	local holder = Instance.new("Frame")
	holder.BackgroundTransparency = 1
	holder.Size = UDim2.fromOffset(1, 1)
	holder.Parent = parent
	local layers = {}
	local shadow = Instance.new("Frame")
	shadow.Position = UDim2.fromOffset(-13, -4)
	shadow.Size = UDim2.fromOffset(26, 8)
	shadow.BackgroundColor3 = Color3.fromRGB(18, 30, 22)
	shadow.BackgroundTransparency = 0.5
	shadow.BorderSizePixel = 0
	shadow.Parent = holder
	local round = Instance.new("UICorner")
	round.CornerRadius = UDim.new(1, 0)
	round.Parent = shadow
	for i, key in avatarLayers do
		local image = self:image(holder)
		image.Position = UDim2.fromOffset(-64, -96)
		image.ZIndex = i + 1
		layers[key] = image
	end
	if name then
		local label = Instance.new("TextLabel")
		label.Size = UDim2.fromOffset(116, 17)
		label.Position = UDim2.fromOffset(-58, -81)
		label.BackgroundColor3 = Color3.fromRGB(22, 43, 35)
		label.BackgroundTransparency = 0.25
		label.BorderSizePixel = 0
		label.Text = name
		label.TextTruncate = Enum.TextTruncate.AtEnd
		label.TextColor3 = Color3.fromRGB(247, 232, 187)
		label.Font = Enum.Font.GothamMedium
		label.TextSize = 11
		label.ZIndex = 8
		label.Parent = holder
	end
	return { holder = holder, layers = layers }
end

function View:pose(avatar, look, facing, state, frame)
	local pose = state .. "-" .. facing .. "-" .. frame
	local lookKey = `{look.clothes}:{look.skin}:{look.hair}:{look.style}`
	if pose == avatar.pose and lookKey == avatar.lookKey then return end
	avatar.pose, avatar.lookKey = pose, lookKey
	local rectangles = self.art.avatar[pose]
	local style = hairLayers[look.style]
	for _, key in avatarLayers do
		local image = avatar.layers[key]
		local rect = rectangles[if key == "hair" then style or "short" else key]
		self:frame(image, rect)
		image.Size = UDim2.fromOffset(128, 128)
		image.Visible = (key ~= "backHair" or look.style == 2) and (key ~= "hair" or style ~= nil)
		local tintKey = if key == "backHair" then "hair" else key
		local palette = self.rules.palettes[tintKey]
		image.ImageColor3 = if palette then Color3.fromHex(palette[look[tintKey]]) else Color3.new(1, 1, 1)
	end
end

function View:move(avatar, x, y)
	avatar.holder.Position = UDim2.fromOffset(math.round(x), math.round(y))
	avatar.holder.ZIndex = self:depth(y)
end

function View:environment(now, readyAt)
	local frame = math.floor(now * 6) % 4 + 1
	if frame ~= self.fireFrame then
		self:frame(self.fire, self.art.fire[frame])
		self.fireFrame = frame
	end
	local ready = now >= readyAt
	self.tree.Visible = ready
	self.stump.Visible = not ready
end

return View
