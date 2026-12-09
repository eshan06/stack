Pod::Spec.new do |s|
  s.name           = 'StackStoreKit'
  s.version        = '1.0.0'
  s.summary        = 'Sells the subscription through StoreKit 2 when no RevenueCat key is set, as in local StoreKit testing.'
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'stack'
  s.homepage       = 'https://github.com/eshan06/stack'
  s.platforms      = { :ios => '18.0' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
