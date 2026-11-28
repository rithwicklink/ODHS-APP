<script lang="ts">
	import { T } from '@threlte/core';
	import { Float, ContactShadows } from '@threlte/extras';
</script>

<!-- Camera setup matching the isometric/perspective view from the video -->
<T.PerspectiveCamera makeDefault position={[0, 2, 8]} fov={45} />

<T.AmbientLight intensity={0.6} />
<T.DirectionalLight position={[5, 10, 5]} intensity={1.5} castShadow />
<T.DirectionalLight position={[-5, 5, -5]} intensity={0.5} color="#00ffcc" /> <!-- Teal rim light -->

<!-- Floating 3D Object (Replace with your own .glb models later) -->
<Float
	speed={2} 
	rotationIntensity={1.5} 
	floatIntensity={2}
	floatingRange={[-0.2, 0.2]}
>
	<T.Mesh position={[0, 0, 0]} rotation={[0.5, -0.5, 0]}>
		<T.TorusKnotGeometry args={[1, 0.3, 128, 32]} />
		<!-- Smooth, premium material similar to the video's 3D assets -->
		<T.MeshStandardMaterial 
			color="#6366f1" 
			roughness={0.2} 
			metalness={0.1}
		/>
	</T.Mesh>
</Float>

<!-- Ground shadow to ground the floating object -->
<ContactShadows scale={10} blur={2} far={2.5} opacity={0.5} />