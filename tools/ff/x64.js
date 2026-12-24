'use strict';
// Where the 64-bit MW3 build stores a record differently from the 32-bit layout OpenAssetTools describes
// (beyond pointers simply being 8 bytes). Found by comparing records with real zones; the proof that they are right
// is that whole zones walk to their exact end and add up to the block sizes in the header.
module.exports = {
  // members that no longer exist
  drop: ['Material.subMaterials'],
  // zone code commands about members that a new shape below no longer has
  skip: ['info.data_ptr', 'info.initial_ptr', 'water_t.H0', 'water_t.wTerm'],
  // [type, member, member it now sits in front of]
  move: [['XModel', 'memUsage', 'invHighMipRadius']],
  // records with a new shape
  define: `
    struct MSSSpeakerLevels { unsigned char input; unsigned char output; unsigned short unknown; float level; };
    struct water_t { // the complex H0 array became two float arrays
      float writable; float* H0a; float* H0b; float* wTerm; int M; int N;
      float sizeX; float sizeZ; float gravity; float windSpeed; float windDir[2]; float amplitude; unsigned int unknown[4];
      GfxImage* image;
    };
    struct AILSOUNDINFO { // starts as the WAV file's own format chunk
      unsigned short formatTag; unsigned short channels; unsigned int rate; unsigned int bytesPerSecond;
      unsigned short blockAlign; unsigned short bits; unsigned short extra; unsigned short unknown0;
      unsigned int wavDataOffset; unsigned int data_len; unsigned int unknown1[5];
    };
    struct MSSChannelMap { int entryCount; MSSSpeakerLevels* entries; };
  `,
  // [type, bytes]: spare space at the end of a record grew
  grow: [['clipMap_t', 24]],
  // largest member alignment inside a record (#pragma pack)
  pack: { MSSChannelMap: 4 },
  commands: `
    set count MSSChannelMap::entries entryCount;
    use water_t;
    set count H0a N * M;
    set count H0b N * M;
    set count wTerm N * M;
  `,
};
