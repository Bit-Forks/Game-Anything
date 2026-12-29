using System;
using System.IO;
using System.Runtime.Serialization.Json;
using System.Text;

namespace GameAnything {
    public static class ConfigReader {
        public class Bundle<T> { public int revision; public Table<T>[] tables; }
        public class Table<T> { public string name; public T[] data; }

        public static T[] Read<T>(string json, int revision, string sheet) {
            var serializer = new DataContractJsonSerializer(typeof(Bundle<T>));
            using (var stream = new MemoryStream(Encoding.UTF8.GetBytes(json))) {
                var bundle = (Bundle<T>)serializer.ReadObject(stream);
                if (bundle.revision != revision) throw new InvalidDataException("Unexpected revision");
                foreach (var table in bundle.tables)
                    if (table.name == sheet) return table.data;
                throw new InvalidDataException("No such sheet");
            }
        }
    }
}
