Pod::Spec.new do |s|
  s.name           = 'DrinkpicksExtras'
  s.version        = '1.0.0'
  s.summary        = 'Shares bar and party facts with the widget, the countdown and the iMessage app'
  s.description    = s.summary
  s.license        = 'UNLICENSED'
  s.author         = 'Future MK'
  s.homepage       = 'https://github.com/Fruglen/drinkpicks'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
