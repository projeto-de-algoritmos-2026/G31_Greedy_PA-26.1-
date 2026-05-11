import { Component, OnInit } from '@angular/core';
import * as L from 'leaflet';
import 'leaflet-routing-machine';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit {
  private map!: L.Map;
  private startPoint: L.LatLng | null = null;
  private endPoint: L.LatLng | null = null;
  private startMarker: L.Marker | null = null;
  private endMarker: L.Marker | null = null;
  private routingControl: any = null;
  private routeCoordinates: L.LatLng[] = [];
  private breakpointMarkers: L.Marker[] = [];
  private totalDistance: number = 0;
  
  breakpoints: number[] = [];
  selectionStatus: { text: string; color: string } | null = { 
    text: 'Clique no mapa para selecionar o ponto de início', 
    color: '#2196f3' 
  };
  
  distanceInfo: string | null = null;
  carCapacity: number | null = null;
  stopsResult: string | null = null;

  constructor() {}

  ngOnInit(): void {
    this.initMap();
  }

  initMap() {
    this.map = L.map('map').setView([-16.0189, -48.0517], 15);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(this.map);

    this.map.on('click', (e: L.LeafletMouseEvent) => this.onMapClick(e));
  }

  private onMapClick(e: L.LeafletMouseEvent): void {
    if (!this.startPoint) {
      this.startPoint = e.latlng;
      this.startMarker = L.marker(e.latlng, {
        icon: L.icon({
          iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
          shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
          iconSize: [25, 41],
          iconAnchor: [12, 41],
          popupAnchor: [1, -34],
          shadowSize: [41, 41]
        })
      }).addTo(this.map);
      this.startMarker.bindPopup('Início').openPopup();
      
      this.selectionStatus = { 
        text: 'Ponto de início definido. Agora, clique no mapa para o ponto de destino.', 
        color: '#ff9800' 
      };
    } else if (!this.endPoint) {
      this.endPoint = e.latlng;
      this.endMarker = L.marker(e.latlng, {
        icon: L.icon({
          iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
          shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
          iconSize: [25, 41],
          iconAnchor: [12, 41],
          popupAnchor: [1, -34],
          shadowSize: [41, 41]
        })
      }).addTo(this.map);
      this.endMarker.bindPopup('Destino').openPopup();
      
      this.selectionStatus = { 
        text: 'Calculando rota...', 
        color: '#9c27b0' 
      };
      
      this.calculateRoute();
    } else if (this.startPoint && this.endPoint && this.routeCoordinates.length > 0) {
      const clickPoint = e.latlng;
      const closestPoint = this.findClosestPointOnRoute(clickPoint);
      
      if (closestPoint) {
        const { point, distance, accumulatedDistance } = closestPoint;
        
        if (distance < 50) {
          this.addGasStation(point, accumulatedDistance);
        }
      }
    }
  }

  private calculateRoute(): void {
    if (!this.startPoint || !this.endPoint) return;

    if (this.routingControl) {
      this.map.removeControl(this.routingControl);
    }

    this.routingControl = (L as any).Routing.control({
      waypoints: [
        L.latLng(this.startPoint.lat, this.startPoint.lng),
        L.latLng(this.endPoint.lat, this.endPoint.lng)
      ],
      routeWhileDragging: false,
      addWaypoints: false,
      draggableWaypoints: false,
      fitSelectedRoutes: true,
      show: false,
      itineraryContainer: document.getElementById('routing-instructions')
    }).addTo(this.map);

    this.routingControl.on('routesfound', (e: any) => {
      const routes = e.routes;
      const route = routes[0];
      
      if (route && route.coordinates) {
        this.calculateAccumulatedDistance(route.coordinates);
        this.selectionStatus = { 
          text: 'Rota calculada! Adicione postos de gasolina clicando ao longo do trajeto.', 
          color: '#4caf50' 
        };
      }
    });

    this.routingControl.on('routingerror', (e: any) => {
      this.selectionStatus = { 
        text: 'Erro ao calcular rota. Tente outros pontos.', 
        color: '#f44336' 
      };
    });
  }

  private calculateAccumulatedDistance(coordinates: L.LatLng[]): void {
    if (coordinates.length < 2) {
      this.distanceInfo = 'Pontos insuficientes para calcular a distância.';
      return;
    }

    this.routeCoordinates = coordinates;
    this.totalDistance = 0;

    for (let i = 0; i < coordinates.length - 1; i++) {
      this.totalDistance += coordinates[i].distanceTo(coordinates[i + 1]);
    }

    const totalKm = (this.totalDistance / 1000).toFixed(2);
    this.distanceInfo = `Distância total: ${totalKm} km`;
  }

  private findClosestPointOnRoute(clickPoint: L.LatLng): { point: L.LatLng; distance: number; accumulatedDistance: number } | null {
    if (this.routeCoordinates.length === 0) return null;

    let closestPoint: L.LatLng | null = null;
    let minDistance = Infinity;
    let accumulatedDistance = 0;
    let closestAccumulatedDistance = 0;

    for (let i = 0; i < this.routeCoordinates.length - 1; i++) {
      const p1 = this.routeCoordinates[i];
      const p2 = this.routeCoordinates[i + 1];
      
      const closest = this.closestPointOnSegment(clickPoint, p1, p2);
      const dist = clickPoint.distanceTo(closest);
      
      if (dist < minDistance) {
        minDistance = dist;
        closestPoint = closest;
        const distToClosest = p1.distanceTo(closest);
        closestAccumulatedDistance = accumulatedDistance + distToClosest;
      }
      
      accumulatedDistance += p1.distanceTo(p2);
    }

    return closestPoint ? { point: closestPoint, distance: minDistance, accumulatedDistance: closestAccumulatedDistance } : null;
  }

  private closestPointOnSegment(point: L.LatLng, p1: L.LatLng, p2: L.LatLng): L.LatLng {
    const x = point.lat, y = point.lng;
    const x1 = p1.lat, y1 = p1.lng;
    const x2 = p2.lat, y2 = p2.lng;
    const A = x - x1, B = y - y1, C = x2 - x1, D = y2 - y1;
    const dot = A * C + B * D, lenSq = C * C + D * D;
    const param = lenSq !== 0 ? dot / lenSq : -1;

    let xx, yy;
    if (param < 0) {
      xx = x1; yy = y1;
    } else if (param > 1) {
      xx = x2; yy = y2;
    } else {
      xx = x1 + param * C; yy = y1 + param * D;
    }

    return L.latLng(xx, yy);
  }

  private addGasStation(point: L.LatLng, distance: number): void {
    const marker = L.marker(point, {
      icon: L.icon({
        iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
        iconSize: [25, 41],
        iconAnchor: [12, 41],
        popupAnchor: [1, -34],
        shadowSize: [41, 41]
      })
    }).addTo(this.map);

    const distanceKm = (distance / 1000).toFixed(2);
    marker.bindPopup(`Posto de Gasolina: ${distanceKm} km`).openPopup();

    this.breakpointMarkers.push(marker);
    this.breakpoints.push(distance);
  }

  calculateMinStops(): void {
    if (!this.totalDistance) {
      this.stopsResult = "Primeiro, calcule uma rota.";
      return;
    }
  
    const carCapacityKm = this.carCapacity;
    if (!carCapacityKm || carCapacityKm <= 0) {
      this.stopsResult = "Por favor, insira uma autonomia válida para o carro.";
      return;
    }
  
    const totalDistanceKm = this.totalDistance / 1000;
    const stations = this.breakpoints.map(d => d / 1000).sort((a, b) => a - b);
    const allStops = [0, ...stations, totalDistanceKm];
  
    for (let i = 0; i < allStops.length - 1; i++) {
      if (allStops[i + 1] - allStops[i] > carCapacityKm) {
        this.stopsResult = `Viagem impossível: trecho entre ${allStops[i].toFixed(2)}km e ${allStops[i + 1].toFixed(2)}km é maior que a autonomia.`;
        return;
      }
    }
  
    let numStops = 0;
    let currentPosition = 0;
    const stopsToMake = [];
  
    while (currentPosition < totalDistanceKm) {
      let furthestReachableStation = -1;
  
      for (let i = 0; i < allStops.length; i++) {
        if (allStops[i] > currentPosition && allStops[i] <= currentPosition + carCapacityKm) {
          furthestReachableStation = allStops[i];
        } else if (allStops[i] > currentPosition + carCapacityKm) {
          break;
        }
      }
  
      if (furthestReachableStation === -1) {
         if (currentPosition + carCapacityKm >= totalDistanceKm) {
          currentPosition = totalDistanceKm;
        } else {
          this.stopsResult = "Não é possível avançar, viagem impossível.";
          return;
        }
      } else {
        if (furthestReachableStation < totalDistanceKm) {
          numStops++;
          stopsToMake.push(furthestReachableStation);
        }
        currentPosition = furthestReachableStation;
      }
    }
  
    if (stopsToMake.length === 0) {
      this.stopsResult = "Não é necessário parar.";
    } else {
      this.stopsResult = `O número mínimo de paradas é: ${numStops}. Pare nos postos em: ${stopsToMake.map(s => s.toFixed(2) + 'km').join(', ')}.`;
    }
  }

  clearSelection(): void {
    this.startPoint = null;
    this.endPoint = null;
    this.distanceInfo = null;
    this.routeCoordinates = [];
    this.breakpoints = [];
    this.totalDistance = 0;
    this.stopsResult = null;
    
    if (this.startMarker) this.map.removeLayer(this.startMarker);
    if (this.endMarker) this.map.removeLayer(this.endMarker);
    
    this.breakpointMarkers.forEach(marker => this.map.removeLayer(marker));
    this.breakpointMarkers = [];
    
    if (this.routingControl) {
      this.map.removeControl(this.routingControl);
      this.routingControl = null;
    }
    
    const instructionsContainer = document.getElementById('routing-instructions');
    if (instructionsContainer) {
      instructionsContainer.innerHTML = '';
    }

    this.selectionStatus = { 
      text: 'Clique no mapa para selecionar o ponto de início', 
      color: '#2196f3' 
    };
  }
}
