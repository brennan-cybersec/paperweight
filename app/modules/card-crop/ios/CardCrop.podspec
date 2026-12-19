Pod::Spec.new do |s|
  s.name           = 'CardCrop'
  s.version        = '1.0.0'
  s.summary        = 'Finds a trading card in a photo and straightens it.'
  s.description    = 'Apple Vision finds the card, Core Image straightens and shrinks it.'
  s.author         = ''
  s.homepage       = 'https://github.com/brennan-cybersec/paperweight'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
