Pod::Spec.new do |s|
  s.name = 'LuneaWidgetBridge'
  s.version = '1.0.0'
  s.summary = 'Local Lunea widget snapshot bridge'
  s.license = 'Proprietary'
  s.author = 'Lunea'
  s.homepage = 'https://github.com/kaa-serpent/Lunea'
  s.source = { git: s.homepage + '.git' }
  s.platform = :ios, '15.1'
  s.swift_version = '5.9'
  s.static_framework = true
  s.source_files = '*.swift'
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'WidgetKit'
end
