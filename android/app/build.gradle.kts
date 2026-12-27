plugins { id("com.android.application") }

// a versão e os arquivos do jogo vêm da pasta de cima: não há cópia no repositório
val game = rootDir.parentFile
val release = Regex("\"version\": \"(\\d+)\\.(\\d+)\\.(\\d+)\"").find(File(game, "package.json").readText())!!.destructured.toList()

val copyGame by tasks.registering(Sync::class) {
    from(File(game, "index.html"), File(game, "style.css"))
    from(File(game, "src")) { into("src") }
    into(layout.buildDirectory.dir("game"))
}

android {
    namespace = "com.skergard"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.skergard"
        minSdk = 26
        targetSdk = 35
        versionName = release.joinToString(".")
        versionCode = release.fold(0) { code, part -> code * 1000 + part.toInt() }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("game"))
}

tasks.named("preBuild") { dependsOn(copyGame) }
