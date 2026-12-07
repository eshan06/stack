Pod::Spec.new do |s|
  s.name           = 'LabelText'
  s.version        = '1.0.0'
  s.summary        = 'Reads the text on a label photo on the phone, with Apple Vision.'
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'stack'
  s.homepage       = 'https://github.com/eshan06/stack'
  s.platforms      = { :ios => '18.0' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
