Pod::Spec.new do |s|
  s.name = 'DraftInspector'
  s.version = '1.0.0'
  s.summary = 'Verify synthetic Journal storage in the disposable simulator.'
  s.homepage = 'https://growpathai.com'
  s.author = 'GrowPathAI'
  s.license = { :type => 'Proprietary' }
  s.source = { :path => '.' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = 'DraftInspectorModule.swift'
end
